<?php

namespace App\Policies;

use App\Models\Ticket;
use App\Models\User;

class TicketPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Ticket $ticket): bool
    {
        return $this->update($user, $ticket) || $ticket->requester_id === $user->id;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Ticket $ticket): bool
    {
        return $user->role === 'admin' || ($user->isStaff() && $user->division_id !== null && (int) $user->division_id === (int) $ticket->service_category_id);
    }

    public function assign(User $user, Ticket $ticket): bool
    {
        return $user->canManageAssignments() && $this->update($user, $ticket);
    }

    public function comment(User $user, Ticket $ticket, string $visibility): bool
    {
        if (! $this->view($user, $ticket)) {
            return false;
        }

        return $visibility !== 'internal' || $this->update($user, $ticket);
    }
}
