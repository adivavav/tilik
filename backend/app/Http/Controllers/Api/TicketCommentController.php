<?php

namespace App\Http\Controllers\Api;

use App\Enums\TicketStatus;
use App\Http\Controllers\Controller;
use App\Services\TicketWorkflow;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;
use App\Http\Resources\TicketCommentResource;
use App\Models\Ticket;
use App\Models\TicketComment;
use App\Models\TicketEvent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TicketCommentController extends Controller
{
    public function store(Request $request, Ticket $ticket, TicketWorkflow $workflow): TicketCommentResource
    {
        $data = $request->validate([
            'body' => ['required', 'string', 'min:1', 'max:4000'],
            'visibility' => ['required', Rule::in(['public', 'internal'])],
        ]);
        $this->authorize('comment', [$ticket, $data['visibility']]);

        $comment = DB::transaction(function () use ($request, $ticket, $data, $workflow): TicketComment {
            $ticket = Ticket::query()->lockForUpdate()->findOrFail($ticket->id);
            if ($ticket->status === TicketStatus::Closed) {
                throw ValidationException::withMessages(['body' => 'Tiket sudah ditutup.']);
            }
            $comment = $ticket->comments()->create([
                'author_id' => $request->user()->id,
                'body' => trim($data['body']),
                'visibility' => $data['visibility'],
            ]);

            if ($data['visibility'] === 'public') {
                $changes = [];
                if ($request->user()->can('update', $ticket) && $request->user()->id !== $ticket->requester_id && ! $ticket->first_responded_at) {
                    $changes['first_responded_at'] = now();
                }
                if ($changes !== []) {
                    $ticket->update($changes);
                }
                if ($ticket->status === TicketStatus::WaitingRequester && $ticket->requester_id === $request->user()->id) {
                    $workflow->move($ticket, TicketStatus::NeedsFollowUp, $request->user(), CarbonImmutable::now('UTC'));
                }
                TicketEvent::query()->create([
                    'ticket_id' => $ticket->id,
                    'actor_id' => $request->user()->id,
                    'event_type' => 'public_reply',
                    'created_at' => now(),
                ]);
            }

            return $comment;
        });

        return new TicketCommentResource($comment->load('author:id,name'));
    }
}
