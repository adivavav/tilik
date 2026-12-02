<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Http\Resources\TicketResource;
use App\Models\ServiceCategory;
use App\Models\Ticket;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class TicketQueue
{
    private const DEADLINE = 'CASE WHEN first_responded_at IS NULL THEN first_response_due_at ELSE resolution_due_at END';

    public function __construct(private SlaCalculator $sla) {}

    public function page(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['sometimes', Rule::enum(TicketStatus::class)],
            'bucket' => ['sometimes', Rule::in(['new', 'working', 'waiting', 'follow_up', 'confirmation', 'closed'])],
            'scope' => ['sometimes', Rule::in(['queue', 'requests', 'work', 'sla'])],
            'work' => ['sometimes', Rule::in(['all', 'unassigned', 'assigned', 'waiting'])],
            'attention' => ['sometimes', Rule::in(['all', 'watch', 'breached', 'follow_up', 'confirmation'])],
            'service_category_id' => ['sometimes', 'integer', 'min:1'],
            'q' => ['sometimes', 'string', 'max:120'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1', 'max:100000'],
        ]);
        $user = $request->user();
        $visible = Ticket::query();
        if (! $user->isStaff()) {
            $visible->where('requester_id', $user->id);
        } elseif ($user->role !== 'admin') {
            $visible->where(fn (Builder $query) => $query->where('requester_id', $user->id)
                ->when($user->division_id !== null, fn (Builder $query) => $query->orWhere('service_category_id', $user->division_id)));
        }

        $now = CarbonImmutable::now('UTC');
        $watchUntil = $this->sla->deadline($now, 60);
        $request->attributes->set('watch_until', $watchUntil);
        $active = (clone $visible)->whereNotIn('status', ['resolved', 'closed', 'waiting_requester']);
        $breached = (clone $active)->whereRaw(self::DEADLINE.' < ?', [$now]);
        $watch = (clone $active)->whereRaw(self::DEADLINE.' BETWEEN ? AND ?', [$now, $watchUntil]);
        $followUp = (clone $visible)->where('status', 'needs_follow_up');
        if ($user->isStaff()) {
            $followUp->where('requester_id', '!=', $user->id);
        }
        $confirmation = (clone $visible)->where('requester_id', $user->id)->where('status', 'resolved');
        $summary = [
            'total' => (clone $visible)->count(),
            'open' => (clone $visible)->whereNotIn('status', ['resolved', 'closed'])->count(),
            'watch' => $watch->count(),
            'breached' => $breached->count(),
            'follow_up' => $user->isStaff() ? $followUp->count() : 0,
            'confirmation' => $confirmation->count(),
        ];

        $scope = $filters['scope'] ?? 'queue';
        $attention = $filters['attention'] ?? 'all';
        $query = clone $visible;
        if ($scope === 'requests') {
            $query->where('requester_id', $user->id);
        } elseif ($scope === 'work') {
            abort_unless($user->isStaff(), 403);
            $query->where('requester_id', '!=', $user->id)->whereNotIn('status', ['resolved', 'closed']);
            match ($filters['work'] ?? 'all') {
                'unassigned' => $query->whereNull('assignee_id')->where('status', '!=', 'waiting_requester'),
                'assigned' => $query->where('assignee_id', $user->id)->where('status', '!=', 'waiting_requester'),
                'waiting' => $query->where('status', 'waiting_requester'),
                default => null,
            };
        } elseif ($scope === 'sla') {
            $query = match ($attention) {
                'watch' => $watch,
                'breached' => $breached,
                'follow_up' => $user->isStaff() ? $followUp : $query->whereRaw('1 = 0'),
                'confirmation' => $confirmation,
                default => $active->whereRaw(self::DEADLINE.' <= ?', [$watchUntil]),
            };
            if (in_array($attention, ['all', 'watch', 'breached'], true)) {
                $query->orderByRaw(self::DEADLINE.' ASC');
            }
        }

        $buckets = [
            'new' => ['new', 'triaged', 'assigned'],
            'working' => ['in_progress'],
            'waiting' => ['waiting_requester'],
            'follow_up' => ['needs_follow_up'],
            'confirmation' => ['resolved'],
            'closed' => ['closed'],
        ];
        $query->when($filters['status'] ?? null, fn (Builder $query, string $status) => $query->where('status', $status));
        $query->when($filters['bucket'] ?? null, fn (Builder $query, string $bucket) => $query->whereIn('status', $buckets[$bucket]));
        $query->when($filters['service_category_id'] ?? null, fn (Builder $query, int $id) => $query->where('service_category_id', $id));
        $query->when($filters['q'] ?? null, function (Builder $query, string $term): void {
            $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], trim($term)).'%';
            $query->where(function (Builder $matches) use ($pattern): void {
                $matches->whereRaw("ticket_code LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("subject LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereHas('requester', fn (Builder $requester) => $requester->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
            });
        });
        $services = ServiceCategory::query()->where(function (Builder $query) use ($visible): void {
            $query->where('is_active', true)->orWhereIn('id', (clone $visible)->select('service_category_id'));
        })->orderBy('name')->get(['id', 'name']);

        $page = $query->with(['serviceCategory', 'requester:id,name', 'assignee:id,name'])
            ->latest()->orderByDesc('id')->paginate((int) ($filters['per_page'] ?? 25))->withQueryString();

        return TicketResource::collection($page)->additional(['summary' => $summary, 'services' => $services]);
    }
}
