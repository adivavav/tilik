<?php

namespace App\Enums;

enum TicketStatus: string
{
    case NewTicket = 'new';
    case Triaged = 'triaged';
    case Assigned = 'assigned';
    case InProgress = 'in_progress';
    case WaitingRequester = 'waiting_requester';
    case NeedsFollowUp = 'needs_follow_up';
    case Resolved = 'resolved';
    case Closed = 'closed';

    public function canTransitionTo(self $next): bool
    {
        $allowed = match ($this) {
            self::NewTicket => [self::Triaged, self::Assigned, self::InProgress, self::WaitingRequester],
            self::Triaged => [self::Assigned, self::InProgress, self::WaitingRequester],
            self::Assigned => [self::InProgress, self::WaitingRequester],
            self::InProgress => [self::WaitingRequester, self::Resolved],
            self::WaitingRequester => [self::NeedsFollowUp, self::InProgress, self::Resolved],
            self::NeedsFollowUp => [self::InProgress, self::WaitingRequester, self::Resolved],
            self::Resolved => [self::Closed, self::NeedsFollowUp],
            self::Closed => [],
        };

        return in_array($next, $allowed, true);
    }
}
