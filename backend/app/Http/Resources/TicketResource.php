<?php

namespace App\Http\Resources;

use App\Enums\TicketStatus;
use App\Services\SlaCalculator;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TicketResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $now = CarbonImmutable::now('UTC');
        $finished = in_array($this->status, [TicketStatus::Resolved, TicketStatus::Closed], true);
        $checkAt = $this->resolved_at ?? $this->waiting_since ?? $now;
        $nextDeadline = $this->first_responded_at ? $this->resolution_due_at : $this->first_response_due_at;
        $watchUntil = $request->attributes->get('watch_until');
        $attention = 'safe';
        if (! $finished && ! $this->waiting_since && $nextDeadline) {
            $watchUntil ??= app(SlaCalculator::class)->deadline($now, 60);
            $attention = $nextDeadline->lessThan($now) ? 'breached' : ($nextDeadline->lessThanOrEqualTo($watchUntil) ? 'watch' : 'safe');
        }

        return [
            'sla' => [
                'response' => $this->outcome($this->first_response_due_at, $this->first_responded_at, $checkAt, $finished),
                'resolution' => $this->outcome($this->resolution_due_at, $this->resolved_at, $checkAt, $finished),
                'attention' => $attention,
            ],
            'id' => $this->id,
            'code' => $this->ticket_code,
            'subject' => $this->subject,
            'description' => $this->description,
            'location' => $this->location,
            'status' => $this->status->value,
            'priority' => $this->priority,
            'impact' => $this->impact,
            'urgency' => $this->urgency,
            'first_response_due_at' => $this->first_response_due_at,
            'resolution_due_at' => $this->resolution_due_at,
            'first_responded_at' => $this->first_responded_at,
            'resolved_at' => $this->resolved_at,
            'paused_seconds' => $this->paused_seconds,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
            'service' => $this->whenLoaded('serviceCategory', fn () => [
                'id' => $this->serviceCategory->id,
                'name' => $this->serviceCategory->name,
                'slug' => $this->serviceCategory->slug,
            ]),
            'requester' => $this->whenLoaded('requester', fn () => [
                'id' => $this->requester?->id,
                'name' => $this->requester?->name,
            ]),
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee ? [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
            ] : null),
            'comments' => TicketCommentResource::collection($this->whenLoaded('comments')),
            'events' => TicketEventResource::collection($this->whenLoaded('events')),
        ];
    }

    private function outcome(?CarbonImmutable $due, ?CarbonImmutable $actual, CarbonImmutable $checkAt, bool $finished): string
    {
        if (! $due) {
            return 'unavailable';
        }
        if ($actual) {
            return $actual->greaterThan($due) ? 'missed' : 'met';
        }
        if ($checkAt->greaterThan($due)) {
            return 'missed';
        }

        return $finished ? 'unrecorded' : ($this->waiting_since ? 'paused' : 'pending');
    }
}
