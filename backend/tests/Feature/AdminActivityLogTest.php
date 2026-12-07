<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminActivityLogTest extends TestCase
{
    use RefreshDatabase;

    private const LOG = '/api/v1/admin/activity-log';
    private const PHARMACIES = '/api/v1/admin/pharmacies';

    public function test_pharmacy_changes_are_recorded_with_the_actor_and_recent_activity_is_capped(): void
    {
        $admin = User::factory()->create(['name' => 'Dashboard Admin', 'platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->actingAs($admin, 'web');
        $details = [
            'name_ar' => 'صيدلية تجريبية',
            'name_en' => 'Audit Pharmacy',
            'license_no' => 'AUDIT-PHARMACY',
            'governorate' => 'Amman',
            'city' => 'Amman',
            'address' => 'Test Address',
            'latitude' => 31.95,
            'longitude' => 35.91,
            'status' => 'pending',
        ];
        $owner = User::factory()->create();
        $id = $this->postJson(self::PHARMACIES, $details + ['owner_email' => $owner->email])->assertCreated()->json('data.id');
        $path = self::PHARMACIES.'/'.$id;
        $this->postJson($path.'/approve')->assertNoContent();
        $this->postJson($path.'/approve')->assertConflict();
        $details['status'] = 'active';
        $details['name_en'] = 'Renamed Pharmacy';
        $this->putJson($path, $details)->assertOk();
        $this->putJson($path, $details)->assertOk();
        $this->deleteJson($path)->assertConflict();
        $legacy = Pharmacy::create(array_replace($details, ['name_en' => 'Legacy Pharmacy', 'license_no' => 'AUDIT-LEGACY']));
        $this->deleteJson(self::PHARMACIES.'/'.$legacy->id)->assertOk();

        AuditLog::forceCreate([
            'action' => 'reservation.expired', 'subject_type' => Reservation::class,
            'subject_id' => 19, 'created_at' => now()->addSecond(),
        ]);
        AuditLog::forceCreate([
            'action' => AuditLog::UPDATED_WITHOUT_ACTOR, 'subject_type' => Pharmacy::class,
            'subject_id' => 99, 'new_values' => ['name_en' => 'Older Pharmacy'], 'created_at' => now()->subDay(),
        ]);

        $this->getJson(self::LOG.'?per_page=5')->assertOk()
            ->assertJsonPath('meta.total', 6)
            ->assertJsonPath('data.0.actor', 'System')
            ->assertJsonPath('data.1.action', 'pharmacy.deleted')
            ->assertJsonPath('data.1.subject_name', 'Legacy Pharmacy')
            ->assertJsonPath('data.1.actor', 'Dashboard Admin')
            ->assertJsonPath('data.2.action', 'pharmacy.updated')
            ->assertJsonPath('data.3.action', 'pharmacy.approved')
            ->assertJsonPath('data.4.action', 'pharmacy.created')
            ->assertJsonMissingPath('data.1.old_values');
        $this->getJson(self::LOG.'?per_page=5&page=2')->assertOk()
            ->assertJsonPath('data.0.actor', 'Actor not recorded');
        $this->getJson(self::LOG.'?action=pharmacy.updated')->assertOk()
            ->assertJsonPath('meta.total', 2)->assertJsonPath('filters.actions.3', 'pharmacy.updated');
        $this->getJson(self::LOG.'?action=pharmacy.updated&actor=named&search=Dashboard%20Admin')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.subject_name', 'Renamed Pharmacy');
        $this->getJson(self::LOG.'?search=Renamed%20Pharmacy')->assertOk()
            ->assertJsonPath('meta.total', 1);
        $this->getJson(self::LOG.'?search=Reservation%20%2319&actor=system')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.action', 'reservation.expired');
        $this->getJson(self::LOG.'?actor=unrecorded&sort=when&direction=asc')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.actor', 'Actor not recorded');
        $this->getJson(self::LOG.'?sort=when&direction=asc')->assertOk()
            ->assertJsonPath('data.0.subject_name', 'Older Pharmacy');
        $this->getJson(self::LOG.'?search=%25')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson(self::LOG.'?actor=unknown')->assertUnprocessable()->assertJsonValidationErrors('actor');
        $this->getJson('/api/v1/admin/dashboard/summary')->assertOk()
            ->assertJsonCount(3, 'recent_activity')
            ->assertJsonPath('recent_activity.0.action', 'pharmacy.deleted')
            ->assertJsonPath('recent_activity.0.subject_available', false)
            ->assertJsonPath('recent_activity.2.action', 'pharmacy.approved');
    }

    public function test_pharmacy_with_a_membership_cannot_be_deleted(): void
    {
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $owner = User::factory()->create();
        $pharmacy = Pharmacy::create([
            'name_ar' => 'صيدلية', 'name_en' => 'Protected Pharmacy', 'license_no' => 'PROTECTED-PHARMACY',
            'address' => 'Test Address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $owner->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);

        $this->actingAs($admin, 'web')->deleteJson(self::PHARMACIES.'/'.$pharmacy->id)->assertConflict();

        $this->assertModelExists($pharmacy);
        $this->assertDatabaseHas('memberships', ['pharmacy_id' => $pharmacy->id, 'user_id' => $owner->id, 'role' => 'owner']);
        $this->assertDatabaseMissing('audit_logs', [
            'subject_type' => Pharmacy::class, 'subject_id' => $pharmacy->id, 'action' => 'pharmacy.deleted',
        ]);
    }

    public function test_activity_log_requires_an_admin(): void
    {
        $this->getJson(self::LOG)->assertUnauthorized();
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]), 'web')
            ->getJson(self::LOG)->assertForbidden();
    }
}
