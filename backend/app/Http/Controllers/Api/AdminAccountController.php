<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceCategory;
use App\Models\User;
use App\Services\TicketWorkflow;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use App\Services\AdminAudit;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class AdminAccountController extends Controller
{
    public function __construct(private AdminAudit $audit) {}

    private const FIELDS = ['id', 'name', 'email', 'role', 'division_id', 'is_active'];

    public function index(Request $request): array
    {
        abort_unless($request->user()->role === 'admin', 403);

        return ['accounts' => User::query()->orderBy('name')->orderBy('id')->get(self::FIELDS)];
    }

    public function store(Request $request): array
    {
        abort_unless($request->user()->role === 'admin', 403);
        $data = $this->validated($request);
        $account = DB::transaction(function () use ($request, $data): User {
            $this->lockDivision($data);
            $account = User::query()->create($data);
            $this->audit->record($request->user(), $account, 'created', [], $this->audit->account($account));

            return $account;
        });

        return $account->only(self::FIELDS);
    }

    public function update(Request $request, User $user, TicketWorkflow $workflow): array
    {
        $this->authorizeManagement($request, $user);
        $data = $this->validated($request, $user);
        $user = DB::transaction(function () use ($request, $user, $data, $workflow): User {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            $this->authorizeManagement($request, $user);
            $this->lockDivision($data, $user->division_id);
            $before = $this->audit->account($user);
            $user->fill($data);
            $passwordChanged = $user->isDirty('password');
            $revoke = $user->isDirty(['email', 'password', 'role', 'division_id', 'is_active']);
            $release = $user->isDirty(['division_id', 'role', 'is_active'])
                && (! $user->is_active || ! $user->isStaff() || $user->isDirty('division_id'));
            $user->save();
            if ($release) {
                $workflow->releaseAssignments($user, $request->user());
            }
            if ($revoke) {
                $this->revokeSessions($user);
            }

            $after = $this->audit->account($user);
            if ($passwordChanged) {
                $after['password_changed'] = true;
            }
            $this->audit->record($request->user(), $user, 'updated', $before, $after);

            return $user;
        }, 3);

        return $user->only(self::FIELDS);
    }

    public function destroy(Request $request, User $user): Response
    {
        $this->authorizeManagement($request, $user);
        DB::transaction(function () use ($request, $user): void {
            $account = User::query()->lockForUpdate()->findOrFail($user->id);
            if ($account->is_active) {
                throw ValidationException::withMessages(['account' => 'Nonaktifkan akun sebelum menghapusnya.']);
            }
            if ($account->requestedTickets()->exists() || $account->assignedTickets()->exists()
                || DB::table('ticket_comments')->where('author_id', $account->id)->exists()
                || DB::table('ticket_events')->where('actor_id', $account->id)->exists()) {
                throw ValidationException::withMessages(['account' => 'Akun memiliki riwayat tiket. Simpan akun dalam status nonaktif untuk menjaga riwayatnya.']);
            }
            $this->revokeSessions($account);
            $this->audit->record($request->user(), $account, 'deleted', $this->audit->account($account), []);
            $account->delete();
        });

        return response()->noContent();
    }

    private function authorizeManagement(Request $request, User $user): void
    {
        abort_unless($request->user()->role === 'admin' && $user->role !== 'admin', 403);
    }

    private function validated(Request $request, ?User $user = null): array
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => Str::lower(trim($request->input('email')))]);
        }
        $email = Rule::unique('users', 'email');
        if ($user) {
            $email->ignore($user);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255', $email],
            'role' => ['required', Rule::in(['employee', 'agent', 'supervisor'])],
            'division_id' => ['nullable', 'required_if:role,agent,supervisor', 'integer'],
            'is_active' => ['required', 'boolean'],
            'password' => [$user ? 'nullable' : 'required', 'string', 'min:12', 'max:72'],
        ], [
            'email.email' => 'Masukkan alamat email yang valid.',
            'email.unique' => 'Email ini sudah dipakai akun lain.',
            'name.min' => 'Nama harus berisi minimal 2 karakter.',
            'division_id.required_if' => 'Pilih tim layanan untuk petugas atau supervisor.',
            'password.required' => 'Isi kata sandi awal.',
            'password.min' => 'Kata sandi harus berisi minimal 12 karakter.',
            'password.max' => 'Kata sandi boleh berisi maksimal 72 byte.',
        ]);

        if (strlen($data['password'] ?? '') > 72 || str_contains($data['password'] ?? '', "\0")) {
            throw ValidationException::withMessages(['password' => 'Gunakan kata sandi hingga 72 byte tanpa karakter kosong.']);
        }
        if (! isset($data['password'])) {
            unset($data['password']);
        }
        $data['division_id'] = $data['role'] === 'employee' ? null : $data['division_id'];

        return $data;
    }

    private function lockDivision(array $data, ?int $currentDivision = null): void
    {
        if ($data['division_id'] === null) {
            return;
        }
        $division = ServiceCategory::query()->lockForUpdate()->find($data['division_id']);
        if (! $division || (! $division->is_active && $division->id !== $currentDivision)) {
            throw ValidationException::withMessages(['division_id' => 'Pilih tim layanan yang aktif.']);
        }
    }

    private function revokeSessions(User $user): void
    {
        if (config('session.driver') === 'database') {
            DB::connection(config('session.connection'))->table(config('session.table'))->where('user_id', $user->id)->delete();
        }
    }

}
