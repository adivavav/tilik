<?php

namespace Tests\Feature;

use App\Enums\TicketStatus;
use App\Models\Holiday;
use App\Models\ServiceCategory;
use App\Models\Ticket;
use App\Models\User;
use App\Services\SlaCalculator;
use Carbon\CarbonImmutable;
use Database\Seeders\ServiceCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class TicketOperationsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['helpdesk.timezone' => 'Asia/Jakarta', 'helpdesk.business_days' => [1, 2, 3, 4, 5]]);
        $this->seed(ServiceCategorySeeder::class);
    }

    public function test_calendar_skips_weekends_and_company_holidays(): void
    {
        Holiday::query()->create(['date' => '2026-12-07', 'name' => 'Libur demo']);
        $sla = app(SlaCalculator::class);
        $friday = CarbonImmutable::parse('2026-12-04 16:00', 'Asia/Jakarta');
        $tuesday = CarbonImmutable::parse('2026-12-08 10:00', 'Asia/Jakarta');

        $this->assertTrue($sla->deadline($friday, 120)->equalTo($tuesday));
        $this->assertSame(7200, $sla->workingSeconds($friday, $tuesday));
    }

    public function test_requester_reply_resumes_business_sla_and_requester_can_reopen_a_solution(): void
    {
        $service = $this->service('it-support');
        $requester = $this->account('employee');
        $agent = $this->account('agent', $service->id);
        $ticket = $this->ticket($requester, $service, [
            'status' => TicketStatus::WaitingRequester,
            'assignee_id' => $agent->id,
            'waiting_since' => '2026-12-04 09:00:00',
            'first_responded_at' => '2026-12-04 08:00:00',
            'first_response_due_at' => '2026-12-04 08:30:00',
            'resolution_due_at' => '2026-12-07 04:00:00',
        ]);
        $this->travelTo(CarbonImmutable::parse('2026-12-07 03:00:00', 'UTC'));
        $this->actingAs($requester)->postJson("/api/tickets/{$ticket->id}/comments", [
            'visibility' => 'public', 'body' => 'Saya lampirkan informasi tambahan di balasan ini.',
        ])->assertCreated();
        $ticket->refresh();
        $this->assertSame(TicketStatus::NeedsFollowUp, $ticket->status);
        $this->assertNull($ticket->waiting_since);
        $this->assertSame(7200, $ticket->paused_seconds);
        $this->assertSame('2026-12-07 06:00:00', $ticket->resolution_due_at->format('Y-m-d H:i:s'));
        $this->assertSame('2026-12-04 08:30:00', $ticket->first_response_due_at->format('Y-m-d H:i:s'));

        $this->actingAs($agent)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'resolved'])
            ->assertOk()->assertJsonPath('data.sla.response', 'met')->assertJsonPath('data.sla.resolution', 'met');
        $this->actingAs($agent)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'needs_follow_up'])
            ->assertForbidden();
        $this->actingAs($requester)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'needs_follow_up'])
            ->assertOk()->assertJsonPath('data.status', 'needs_follow_up');
        $this->assertNull($ticket->fresh()->resolved_at);
        $this->actingAs($agent)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'resolved'])->assertOk();
        $this->actingAs($requester)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'closed'])
            ->assertOk()->assertJsonPath('data.status', 'closed');
        $this->postJson("/api/tickets/{$ticket->id}/comments", ['visibility' => 'public', 'body' => 'Sudah ditutup.'])
            ->assertUnprocessable();
    }

    public function test_agent_records_public_response_before_pausing_or_proposing_a_solution(): void
    {
        $service = $this->service('it-support');
        $requester = $this->account('employee');
        $agent = $this->account('agent', $service->id);
        $ticket = $this->ticket($requester, $service, ['status' => TicketStatus::InProgress, 'assignee_id' => $agent->id]);

        $this->actingAs($agent)->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'waiting_requester'])->assertUnprocessable();
        $this->postJson("/api/tickets/{$ticket->id}/comments", ['visibility' => 'internal', 'body' => 'Catatan tim.'])->assertCreated();
        $this->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'resolved'])->assertUnprocessable();
        $this->postJson("/api/tickets/{$ticket->id}/comments", ['visibility' => 'public', 'body' => 'Mohon kirim waktu kejadian.'])->assertCreated();
        $this->patchJson("/api/tickets/{$ticket->id}/status", ['status' => 'waiting_requester'])->assertOk();
        $this->actingAs($requester)->getJson("/api/tickets/{$ticket->id}")->assertOk()->assertJsonCount(1, 'data.comments');
    }

    public function test_assignment_stays_in_team_and_open_work_is_released_when_agent_changes_team(): void
    {
        $service = $this->service('it-support');
        $other = $this->service('fasilitas');
        $requester = $this->account('employee');
        $supervisor = $this->account('supervisor', $service->id);
        $agent = $this->account('agent', $service->id);
        $outsider = $this->account('agent', $other->id);
        $admin = $this->account('admin');
        $ticket = $this->ticket($requester, $service);
        $closed = $this->ticket($requester, $service, ['status' => TicketStatus::Closed, 'assignee_id' => $agent->id]);

        $this->actingAs($requester)->getJson("/api/tickets/{$ticket->id}/assignees")->assertForbidden();
        $this->actingAs($supervisor)->getJson("/api/tickets/{$ticket->id}/assignees")
            ->assertOk()->assertJsonCount(2, 'data')->assertJsonMissing(['id' => $outsider->id]);
        $this->patchJson("/api/tickets/{$ticket->id}/assignee", ['assignee_id' => $outsider->id])->assertUnprocessable();
        $this->patchJson("/api/tickets/{$ticket->id}/assignee", ['assignee_id' => $agent->id])
            ->assertOk()->assertJsonPath('data.assignee.id', $agent->id);

        $this->actingAs($admin)->patchJson("/api/admin/accounts/{$agent->id}", [
            'name' => $agent->name, 'email' => $agent->email, 'role' => 'agent', 'division_id' => $other->id, 'is_active' => true,
        ])->assertOk();
        $this->assertSame(TicketStatus::Triaged, $ticket->fresh()->status);
        $this->assertNull($ticket->fresh()->assignee_id);
        $this->assertSame($agent->id, $closed->fresh()->assignee_id);
        $this->assertDatabaseHas('ticket_events', ['ticket_id' => $ticket->id, 'event_type' => 'assignment_released']);
        $this->getJson('/api/admin/audit?entity=account')->assertOk()
            ->assertJsonPath('data.0.before.division_id', $service->id)->assertJsonPath('data.0.after.division_id', $other->id);
        $this->actingAs($requester)->getJson('/api/admin/audit')->assertForbidden();
    }

    public function test_queue_search_and_sla_summary_include_old_visible_tickets_only(): void
    {
        $service = $this->service('it-support');
        $outsideService = $this->service('fasilitas');
        $requester = $this->account('employee');
        $agent = $this->account('agent', $service->id);
        $this->ticket($requester, $service, ['subject' => 'VPN lama', 'first_response_due_at' => now()->subDay()]);
        $this->ticket($requester, $outsideService, ['subject' => 'VPN di luar tim', 'first_response_due_at' => now()->subDay()]);
        for ($i = 0; $i < 105; $i++) {
            $this->ticket($requester, $service, ['subject' => "Permintaan biasa $i"]);
        }

        $this->actingAs($agent)->getJson('/api/tickets?per_page=20&page=2')
            ->assertOk()->assertJsonCount(20, 'data')->assertJsonPath('meta.total', 106)
            ->assertJsonPath('summary.breached', 1);
        $this->getJson('/api/tickets?scope=sla&attention=breached')
            ->assertOk()->assertJsonPath('data.0.subject', 'VPN lama')->assertJsonCount(1, 'data');
        $this->getJson('/api/tickets?q=VPN%20lama')
            ->assertOk()->assertJsonPath('data.0.subject', 'VPN lama')->assertJsonCount(1, 'data');
    }

    public function test_service_changes_are_audited_and_passwords_are_not_serialized(): void
    {
        $admin = $this->account('admin');
        $seed = $this->service('it-support');
        $this->actingAs($admin)->patchJson("/api/admin/services/{$seed->id}", [
            'name' => $seed->name, 'description' => $seed->description, 'is_active' => true,
            'sla' => [
                'low' => ['first_response_minutes' => 240, 'resolution_minutes' => 960],
                'normal' => ['first_response_minutes' => 135, 'resolution_minutes' => 480],
                'high' => ['first_response_minutes' => 30, 'resolution_minutes' => 240],
            ],
        ])->assertOk();
        $user = $this->account('employee');
        $newPassword = Str::random(24);
        $this->patchJson("/api/admin/accounts/{$user->id}", [
            'name' => $user->name, 'email' => $user->email, 'role' => 'employee',
            'is_active' => true, 'password' => $newPassword,
        ])->assertOk();
        $result = $this->getJson('/api/admin/audit')->assertOk()
            ->assertJsonPath('data.0.after.password_changed', true)
            ->assertJsonPath('data.1.before.sla.normal.first_response_minutes', 120)
            ->assertJsonPath('data.1.after.sla.normal.first_response_minutes', 135);
        $this->assertStringNotContainsString($newPassword, $result->getContent());
        $this->assertStringNotContainsString($user->fresh()->password, $result->getContent());
    }

    private function account(string $role, ?int $division = null): User
    {
        return User::factory()->create(['role' => $role, 'division_id' => $division, 'is_active' => true]);
    }

    private function service(string $slug): ServiceCategory
    {
        return ServiceCategory::query()->where('slug', $slug)->firstOrFail();
    }

    private function ticket(User $requester, ServiceCategory $service, array $attributes = []): Ticket
    {
        return Ticket::query()->create($attributes + [
            'ticket_code' => 'HD-'.Str::ulid(), 'subject' => 'Permintaan bantuan', 'description' => 'Layanan perlu diperiksa.',
            'requester_id' => $requester->id, 'service_category_id' => $service->id, 'status' => TicketStatus::NewTicket,
            'priority' => 'normal', 'impact' => 'medium', 'urgency' => 'medium',
            'first_response_due_at' => now()->addDays(3), 'resolution_due_at' => now()->addDays(4),
        ]);
    }
}
