<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Models\ServiceCategory;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class CreateHelpdeskUser extends Command
{
    protected $signature = 'helpdesk:user {name} {email} {--role=employee} {--division=}';

    protected $description = 'Create a helpdesk account with a prompted password.';

    public function handle(): int
    {
        $name = trim((string) $this->argument('name'));
        $email = Str::lower(trim((string) $this->argument('email')));
        $role = (string) $this->option('role');

        if ($name === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Name and a valid email address are required.');

            return self::FAILURE;
        }
        if (! in_array($role, ['employee', 'agent', 'supervisor', 'admin'], true)) {
            $this->error('Role must be employee, agent, supervisor, or admin.');

            return self::FAILURE;
        }
        if (User::query()->where('email', $email)->exists()) {
            $this->error('An account with that email already exists.');

            return self::FAILURE;
        }

        $division = ServiceCategory::query()->where('slug', (string) $this->option('division'))->where('is_active', true)->first();
        if (in_array($role, ['agent', 'supervisor'], true) && ! $division) {
            $this->error('Pilih divisi aktif dengan --division.');

            return self::FAILURE;
        }

        $password = (string) $this->secret('Password (minimum 12 characters)');
        if (strlen($password) < 12) {
            $this->error('Password must be at least 12 characters.');

            return self::FAILURE;
        }

        (new User)->forceFill([
            'name' => $name,
            'email' => $email,
            'role' => $role,
            'division_id' => $division?->id,
            'password' => Hash::make($password),
        ])->save();
        $this->info('Helpdesk account created.');

        return self::SUCCESS;
    }
}
