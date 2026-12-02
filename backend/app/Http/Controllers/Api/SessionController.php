<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class SessionController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email:rfc', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);
        $credentials['email'] = Str::lower(trim($credentials['email']));

        if (! Auth::guard('web')->attempt($credentials + ['is_active' => true])) {
            Log::notice('Helpdesk sign-in rejected', [
                'identity_hash' => hash('sha256', $credentials['email']),
                'ip' => $request->ip(),
            ]);

            return response()->json(['message' => 'Email atau kata sandi tidak cocok.'], 422);
        }

        $request->session()->regenerate();
        $user = $request->user();

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'role' => $user->role,
            'division_id' => $user->division_id,
        ]);
    }

    public function destroy(Request $request): JsonResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['message' => 'Sesi berakhir.']);
    }
}
