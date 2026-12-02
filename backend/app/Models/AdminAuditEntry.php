<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AdminAuditEntry extends Model
{
    public $timestamps = false;

    protected $fillable = ['actor_id', 'actor_name', 'entity', 'entity_id', 'entity_name', 'action', 'before', 'after', 'created_at'];

    protected function casts(): array
    {
        return ['before' => 'array', 'after' => 'array', 'created_at' => 'immutable_datetime'];
    }
}
