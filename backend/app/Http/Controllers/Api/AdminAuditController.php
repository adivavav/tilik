<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AdminAuditEntry;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Validation\Rule;

class AdminAuditController extends Controller
{
    public function __invoke(Request $request): LengthAwarePaginator
    {
        abort_unless($request->user()->role === 'admin', 403);
        $filters = $request->validate(['entity' => ['sometimes', Rule::in(['account', 'service'])]]);

        return AdminAuditEntry::query()
            ->when($filters['entity'] ?? null, fn ($query, $entity) => $query->where('entity', $entity))
            ->latest('id')->paginate(20);
    }
}
