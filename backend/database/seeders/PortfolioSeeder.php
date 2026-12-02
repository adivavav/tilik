<?php

namespace Database\Seeders;

use App\Enums\TicketStatus;
use App\Models\ServiceCategory;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class PortfolioSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local')) {
            throw new RuntimeException('Seeder portofolio hanya boleh dijalankan pada APP_ENV=local.');
        }

        $password = config('helpdesk.demo_password');
        if (! is_string($password) || strlen($password) < 12 || strlen($password) > 72) {
            throw new RuntimeException('Isi HELPDESK_DEMO_PASSWORD dengan 12–72 byte di backend/.env.');
        }

        $this->call(ServiceCategorySeeder::class);

        DB::transaction(function () use ($password): void {
            $hash = Hash::make($password);
            $requester = $this->account('rani', 'Rani Pratama', 'employee', $hash);
            $colleague = $this->account('bagas', 'Bagas Putra', 'employee', $hash);
            $this->account('admin', 'Admin Tilik', 'admin', $hash);
            $now = now();

            $examples = [
                ['it-support', 'dimas', 'Dimas Putra', $requester, 'VPN terputus saat rapat', 'Beberapa anggota tim tidak dapat membuka aplikasi internal setelah VPN terputus.', 'high', -25],
                ['fasilitas', 'maya', 'Maya Putri', $colleague, 'Lampu ruang rapat Kenari berkedip', 'Lampu di dekat pintu berkedip sejak pagi. Ruang digunakan kembali siang ini.', 'normal', 40],
                ['administrasi', 'nadia', 'Nadia Rahman', $requester, 'Permintaan surat keterangan kerja', 'Saya membutuhkan surat berbahasa Indonesia untuk pengajuan administrasi pribadi.', 'low', 180],
            ];

            foreach ($examples as $index => [$slug, $login, $name, $author, $subject, $description, $priority, $minutes]) {
                $service = ServiceCategory::query()->where('slug', $slug)->firstOrFail();
                $this->account($login, $name, 'agent', $hash, $service->id);
                if ($slug === 'it-support') {
                    $this->account('supervisor.it', 'Ayu Lestari', 'supervisor', $hash, $service->id);
                }
                $ticket = Ticket::query()->firstOrCreate(
                    ['ticket_code' => 'HD-DEMO-00'.($index + 1)],
                    [
                        'service_category_id' => $service->id,
                        'requester_id' => $author->id,
                        'subject' => $subject,
                        'description' => $description,
                        'location' => 'Kantor Jakarta',
                        'status' => TicketStatus::NewTicket,
                        'priority' => $priority,
                        'impact' => $priority === 'normal' ? 'medium' : $priority,
                        'urgency' => $priority === 'normal' ? 'medium' : $priority,
                        'first_response_due_at' => $now->copy()->addMinutes($minutes),
                        'resolution_due_at' => $now->copy()->addHours(8 + $index * 4),
                    ],
                );

                if ($ticket->wasRecentlyCreated) {
                    $ticket->events()->create([
                        'actor_id' => $author->id,
                        'event_type' => 'created',
                        'to_status' => TicketStatus::NewTicket->value,
                        'created_at' => $now,
                    ]);
                }
            }
        });
    }

    private function account(string $login, string $name, string $role, string $hash, ?int $division = null): User
    {
        $user = User::query()->firstOrNew(['email' => $login.'@helpdesk.test']);
        $user->forceFill([
            'name' => $name,
            'role' => $role,
            'division_id' => $division,
            'password' => $hash,
        ])->save();

        return $user;
    }
}
