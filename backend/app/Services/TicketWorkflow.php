<?php

namespace App\Services;

use App\Enums\TicketStatus;
use App\Models\Ticket;
use App\Models\User;
use Carbon\CarbonImmutable;

class TicketWorkflow
{
    public function __construct(private SlaCalculator $sla) {}

    public function move(Ticket $ticket, TicketStatus $next, User $actor, CarbonImmutable $now): void
    {
        $previous = $ticket->status;
        $changes = ['status' => $next];

        if ($next === TicketStatus::WaitingRequester) {
            $changes['waiting_since'] = $now;
        }
        if ($previous === TicketStatus::WaitingRequester && $ticket->waiting_since) {
            $start = $ticket->waiting_since;
            $paused = $this->sla->workingSeconds($start, $now);
            $changes['waiting_since'] = null;
            $changes['paused_seconds'] = $ticket->paused_seconds + $paused;
            $firstEnd = $ticket->first_responded_at ?? $now;
            if ($firstEnd->greaterThan($start)) {
                $changes['first_response_due_at'] = $this->extend($ticket->first_response_due_at, $start, $this->sla->workingSeconds($start, $firstEnd));
            }
            $changes['resolution_due_at'] = $this->extend($ticket->resolution_due_at, $start, $paused);
        }
        if ($next === TicketStatus::Resolved) {
            $changes['resolved_at'] = $now;
        }
        if ($previous === TicketStatus::Resolved && $next === TicketStatus::NeedsFollowUp && $ticket->resolved_at) {
            $start = $ticket->resolved_at;
            $paused = $this->sla->workingSeconds($start, $now);
            $changes['resolution_due_at'] = $this->extend($ticket->resolution_due_at, $start, $paused);
            $changes['paused_seconds'] = $ticket->paused_seconds + $paused;
            $changes['resolved_at'] = null;
        }

        $ticket->update($changes);
        $ticket->events()->create([
            'actor_id' => $actor->id,
            'event_type' => 'status_changed',
            'from_status' => $previous->value,
            'to_status' => $next->value,
            'created_at' => $now,
        ]);
    }

    public function releaseAssignments(User $assignee, User $actor): void
    {
        $assignee->assignedTickets()->where('status', '!=', TicketStatus::Closed->value)
            ->lockForUpdate()->chunkById(100, function ($tickets) use ($actor, $assignee): void {
                foreach ($tickets as $ticket) {
                    $previous = $ticket->status;
                    $next = $previous === TicketStatus::Assigned ? TicketStatus::Triaged : $previous;
                    $ticket->update(['assignee_id' => null, 'status' => $next]);
                    $ticket->events()->create([
                        'actor_id' => $actor->id,
                        'event_type' => 'assignment_released',
                        'from_status' => $previous->value,
                        'to_status' => $next->value,
                        'details' => ['previous_assignee_id' => $assignee->id],
                        'created_at' => now(),
                    ]);
                }
            });
    }

    private function extend(?CarbonImmutable $deadline, CarbonImmutable $pause, int $seconds): ?CarbonImmutable
    {
        return $deadline && $deadline->greaterThanOrEqualTo($pause)
            ? $this->sla->advance($deadline, $seconds)
            : $deadline;
    }
}
