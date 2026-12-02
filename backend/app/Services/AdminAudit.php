<?php

namespace App\Services;

use App\Models\AdminAuditEntry;
use App\Models\ServiceCategory;
use App\Models\User;

class AdminAudit
{
    public function account(User $user): array
    {
        return $user->only(['name', 'email', 'role', 'division_id', 'is_active']);
    }

    public function service(ServiceCategory $service): array
    {
        return $service->only(['name', 'description', 'is_active']) + [
            'sla' => $service->slaPolicies()->orderBy('priority')->get(['priority', 'first_response_minutes', 'resolution_minutes'])
                ->keyBy('priority')->map(fn ($policy) => $policy->only(['first_response_minutes', 'resolution_minutes']))->all(),
        ];
    }

    public function record(User $actor, User|ServiceCategory $entity, string $action, array $before, array $after): void
    {
        if ($before === $after) {
            return;
        }

        AdminAuditEntry::query()->create([
            'actor_id' => $actor->id,
            'actor_name' => $actor->name,
            'entity' => $entity instanceof User ? 'account' : 'service',
            'entity_id' => $entity->id,
            'entity_name' => $entity->name,
            'action' => $action,
            'before' => $before,
            'after' => $after,
            'created_at' => now(),
        ]);
    }
}
