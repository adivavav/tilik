<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TicketEventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'type' => $this->event_type,
            'from_status' => $this->from_status,
            'to_status' => $this->to_status,
            'created_at' => $this->created_at,
            'actor' => ['id' => $this->actor?->id, 'name' => $this->actor?->name],
        ];
    }
}
