<?php

namespace App\Http\Controllers\Api;

use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\TicketResource;
use App\Models\ServiceCategory;
use App\Models\Ticket;
use App\Models\TicketEvent;
use App\Services\SlaCalculator;
use Carbon\CarbonImmutable;
use App\Models\User;
use App\Services\TicketQueue;
use App\Services\TicketWorkflow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TicketController extends Controller
{
    public function index(Request $request, TicketQueue $queue): mixed
    {
        return $queue->page($request);
    }

    public function store(Request $request, SlaCalculator $slaCalculator): TicketResource
    {
        $data = $request->validate([
            'service_category_id' => ['required', 'integer', 'exists:service_categories,id'],
            'subject' => ['required', 'string', 'min:5', 'max:120'],
            'description' => ['required', 'string', 'min:10', 'max:4000'],
            'location' => ['nullable', 'string', 'max:120'],
            'impact' => ['required', Rule::in(['low', 'medium', 'high'])],
            'urgency' => ['required', Rule::in(['low', 'medium', 'high'])],
        ], [
            'required' => ':attribute wajib diisi.',
            'string' => ':attribute harus berupa teks.',
            'integer' => ':attribute tidak valid.',
            'min.string' => ':attribute harus berisi minimal :min karakter.',
            'max.string' => ':attribute boleh berisi maksimal :max karakter.',
            'exists' => ':attribute tidak ditemukan.',
            'in' => 'Pilihan :attribute tidak valid.',
        ], [
            'service_category_id' => 'Layanan',
            'subject' => 'Ringkasan',
            'description' => 'Deskripsi',
            'location' => 'Lokasi',
            'impact' => 'dampak',
            'urgency' => 'urgensi',
        ]);
        $this->authorize('create', Ticket::class);

        $priority = $this->priorityFromImpactAndUrgency($data['impact'], $data['urgency']);
        $ticket = DB::transaction(function () use ($request, $data, $priority, $slaCalculator): Ticket {
            $category = ServiceCategory::query()->where('is_active', true)->lockForUpdate()->with('slaPolicies')->find($data['service_category_id']);
            if (! $category) {
                throw ValidationException::withMessages(['service_category_id' => 'Layanan ini sedang tidak tersedia.']);
            }
            $policy = $category->slaPolicies->firstWhere('priority', $priority);
            if (! $policy) {
                throw ValidationException::withMessages(['service_category_id' => 'Target layanan belum dikonfigurasi.']);
            }
            $now = CarbonImmutable::now('UTC');
            $ticket = Ticket::query()->create([
                'ticket_code' => 'HD-'.Str::upper((string) Str::ulid()),
                'service_category_id' => $category->id,
                'requester_id' => $request->user()->id,
                'subject' => trim($data['subject']),
                'description' => trim($data['description']),
                'location' => isset($data['location']) ? trim($data['location']) : null,
                'status' => TicketStatus::NewTicket,
                'priority' => $priority,
                'impact' => $data['impact'],
                'urgency' => $data['urgency'],
                'first_response_due_at' => $slaCalculator->deadline($now, $policy->first_response_minutes),
                'resolution_due_at' => $slaCalculator->deadline($now, $policy->resolution_minutes),
            ]);

            TicketEvent::query()->create([
                'ticket_id' => $ticket->id,
                'actor_id' => $request->user()->id,
                'event_type' => 'created',
                'to_status' => TicketStatus::NewTicket->value,
                'created_at' => $now,
            ]);

            return $ticket;
        });

        return new TicketResource($ticket->load(['serviceCategory', 'requester:id,name', 'assignee:id,name']));
    }

    public function show(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('view', $ticket);
        $staff = $request->user()->can('update', $ticket);
        $ticket->load([
            'serviceCategory',
            'requester:id,name',
            'assignee:id,name',
            'comments' => fn ($query) => $staff ? $query->with('author:id,name')->latest() : $query->where('visibility', 'public')->with('author:id,name')->latest(),
            'events' => fn ($query) => $query->with('actor:id,name')->latest(),
        ]);

        return new TicketResource($ticket);
    }

    public function updateStatus(Request $request, Ticket $ticket, TicketWorkflow $workflow): TicketResource
    {
        $data = $request->validate(['status' => ['required', Rule::enum(TicketStatus::class)]]);
        $next = TicketStatus::from($data['status']);
        DB::transaction(function () use ($request, $ticket, $next, $workflow): void {
            $actor = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_unless($actor->is_active, 403);
            $ticket = Ticket::query()->lockForUpdate()->findOrFail($ticket->id);
            $previous = $ticket->status;
            if (in_array($next, [TicketStatus::Closed, TicketStatus::NeedsFollowUp], true)) {
                abort_unless($ticket->requester_id === $actor->id && $previous === TicketStatus::Resolved, 403);
            } else {
                abort_unless($actor->can('update', $ticket), 403);
            }
            if (in_array($next, [TicketStatus::WaitingRequester, TicketStatus::Resolved], true) && ! $ticket->first_responded_at) {
                throw ValidationException::withMessages(['status' => 'Kirim balasan publik sebelum meminta informasi atau mengajukan solusi.']);
            }
            $claim = $previous === TicketStatus::InProgress && $next === $previous && ! $ticket->assignee_id;
            if (! $claim && ! $previous->canTransitionTo($next)) {
                throw ValidationException::withMessages(['status' => 'Perubahan status ini tidak diizinkan.']);
            }
            if ($next === TicketStatus::InProgress && ! $ticket->assignee_id) {
                $ticket->update(['assignee_id' => $actor->id]);
                $ticket->events()->create([
                    'actor_id' => $actor->id,
                    'event_type' => 'assigned',
                    'from_status' => $previous->value,
                    'to_status' => $next->value,
                    'created_at' => now(),
                ]);
            }
            if ($claim) {
                return;
            }
            $workflow->move($ticket, $next, $actor, CarbonImmutable::now('UTC'));
        }, 3);

        return new TicketResource($ticket->fresh()->load(['serviceCategory', 'requester:id,name', 'assignee:id,name']));
    }

    public function assignees(Ticket $ticket): array
    {
        $this->authorize('assign', $ticket);

        return ['data' => User::query()->where('division_id', $ticket->service_category_id)
            ->whereIn('role', ['agent', 'supervisor'])->where('is_active', true)
            ->orderBy('name')->get(['id', 'name'])];
    }

    public function assign(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('assign', $ticket);
        $data = $request->validate(['assignee_id' => ['required', 'integer', 'exists:users,id']]);
        DB::transaction(function () use ($request, $ticket, $data): void {
            $ids = array_unique([$request->user()->id, (int) $data['assignee_id']]);
            $users = User::query()->whereKey($ids)->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $actor = $users[$request->user()->id] ?? null;
            $assignee = $users[(int) $data['assignee_id']] ?? null;
            $ticket = Ticket::query()->lockForUpdate()->findOrFail($ticket->id);
            abort_unless($actor?->is_active && $actor->can('assign', $ticket), 403);

            if (! $assignee?->is_active || ! in_array($assignee->role, ['agent', 'supervisor'], true)
                || (int) $assignee->division_id !== (int) $ticket->service_category_id) {
                throw ValidationException::withMessages(['assignee_id' => 'Pilih petugas aktif dari tim layanan ini.']);
            }
            if (in_array($ticket->status, [TicketStatus::Resolved, TicketStatus::Closed], true)) {
                throw ValidationException::withMessages(['assignee_id' => 'Tiket ini tidak sedang dikerjakan.']);
            }
            if ($ticket->assignee_id === $assignee->id) {
                return;
            }

            $previousAssignee = $ticket->assignee_id;
            $previousStatus = $ticket->status;
            $ticket->update([
                'assignee_id' => $assignee->id,
                'status' => in_array($ticket->status, [TicketStatus::NewTicket, TicketStatus::Triaged], true) ? TicketStatus::Assigned : $ticket->status,
            ]);
            $ticket->events()->create([
                'actor_id' => $actor->id,
                'event_type' => 'assigned',
                'from_status' => $previousStatus->value,
                'to_status' => $ticket->status->value,
                'details' => ['previous_assignee_id' => $previousAssignee, 'assignee_id' => $assignee->id],
                'created_at' => CarbonImmutable::now('UTC'),
            ]);
        }, 3);

        return new TicketResource($ticket->fresh()->load(['serviceCategory', 'requester:id,name', 'assignee:id,name']));
    }

    private function priorityFromImpactAndUrgency(string $impact, string $urgency): string
    {
        if ($impact === 'high' && $urgency === 'high') {
            return 'high';
        }
        if ($impact === 'low' && $urgency === 'low') {
            return 'low';
        }

        return 'normal';
    }
}
