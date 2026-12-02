<?php

use App\Http\Controllers\Api\AdminAccountController;
use App\Http\Controllers\Api\AdminAuditController;
use App\Http\Controllers\Api\AdminServiceController;
use App\Http\Controllers\Api\SessionController;
use App\Http\Controllers\Api\TicketCommentController;
use App\Http\Controllers\Api\TicketController;
use App\Http\Middleware\RequireActiveAccount;
use App\Models\ServiceCategory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/login', [SessionController::class, 'store'])->middleware(['guest:web', 'throttle:login']);
Route::post('/logout', [SessionController::class, 'destroy'])->middleware('auth:sanctum');

Route::middleware(['auth:sanctum', RequireActiveAccount::class, 'throttle:api'])->group(function (): void {
    Route::get('/user', function (Request $request) {
        $user = $request->user();
        return ['id' => $user->id, 'name' => $user->name, 'email' => $user->email, 'role' => $user->role, 'division_id' => $user->division_id];
    });

    Route::get('/service-categories', function () {
        return ServiceCategory::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'slug', 'description', 'first_response_minutes', 'resolution_minutes']);
    });

    Route::get('/admin/services', [AdminServiceController::class, 'index']);
    Route::post('/admin/services', [AdminServiceController::class, 'store']);
    Route::patch('/admin/services/{serviceCategory}', [AdminServiceController::class, 'update']);
    Route::patch('/admin/services/{serviceCategory}/active', [AdminServiceController::class, 'toggle']);
    Route::delete('/admin/services/{serviceCategory}', [AdminServiceController::class, 'destroy']);
    Route::get('/admin/audit', AdminAuditController::class);
    Route::get('/admin/accounts', [AdminAccountController::class, 'index']);
    Route::post('/admin/accounts', [AdminAccountController::class, 'store']);
    Route::patch('/admin/accounts/{user}', [AdminAccountController::class, 'update']);
    Route::delete('/admin/accounts/{user}', [AdminAccountController::class, 'destroy']);

    Route::get('/tickets', [TicketController::class, 'index']);
    Route::post('/tickets', [TicketController::class, 'store']);
    Route::get('/tickets/{ticket}', [TicketController::class, 'show']);
    Route::patch('/tickets/{ticket}/status', [TicketController::class, 'updateStatus']);
    Route::get('/tickets/{ticket}/assignees', [TicketController::class, 'assignees']);
    Route::patch('/tickets/{ticket}/assignee', [TicketController::class, 'assign']);
    Route::post('/tickets/{ticket}/comments', [TicketCommentController::class, 'store']);
});
