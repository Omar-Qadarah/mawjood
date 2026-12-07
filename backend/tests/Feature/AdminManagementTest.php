<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminManagementTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
    }

    public function test_weekly_hours_and_language_rules(): void
    {
        $this->actingAs($this->admin(), 'web');
        $payload = $this->pharmacyData() + ['owner_email' => User::factory()->create()->email];
        $slot = ['day' => 'sunday', 'opens_at' => '09:00', 'closes_at' => '17:00'];

        $id = $this->postJson('/api/v1/admin/pharmacies', $payload + ['opening_hours' => [$slot]])
            ->assertCreated()->assertJsonPath('data.opening_hours.0', $slot)->json('data.id');
        $this->getJson('/api/v1/admin/pharmacy-sites')->assertOk()->assertJsonPath('data.0.id', $id);
        $this->patchJson('/api/v1/admin/pharmacies/'.$id, ['name_ar' => 'English', 'name_en' => 'صيدلية'])
            ->assertUnprocessable()->assertJsonValidationErrors(['name_ar', 'name_en']);
        $this->patchJson('/api/v1/admin/pharmacies/'.$id, ['opening_hours' => [
            $slot, ['day' => 'sunday', 'opens_at' => '16:00', 'closes_at' => '18:00'],
        ]])->assertUnprocessable()->assertJsonValidationErrors('opening_hours');
    }

    private function pharmacyData(): array
    {
        return [
            'name_ar' => 'صيدلية الاختبار',
            'name_en' => 'Test Pharmacy',
            'license_no' => 'ADMIN-TEST',
            'address' => 'Test Address',
            'governorate' => 'Amman',
            'city' => 'Sahab',
            'latitude' => 31.87,
            'longitude' => 36.00,
        ];
    }

    public function test_admin_can_create_an_active_pharmacy_with_jordanian_details(): void
    {
        $slot = ['date' => '2026-12-01', 'opens_at' => '09:00', 'closes_at' => '13:00'];
        $owner = User::factory()->create();
        $id = $this->actingAs($this->admin(), 'web')
            ->postJson('/api/v1/admin/pharmacies', $this->pharmacyData() + [
                'owner_email' => $owner->email,
                'status' => 'active',
                'phone' => '079 123 4567',
                'opening_hours' => [$slot],
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'active')
            ->assertJsonPath('data.phone', '+962791234567')
            ->assertJsonPath('data.opening_hours.0', $slot)
            ->json('data.id');

        $this->getJson('/api/v1/admin/pharmacies?governorate=Amman&city=Sahab')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $id);
        $this->getJson('/api/v1/admin/pharmacies/'.$id)
            ->assertJsonPath('data.governorate', 'Amman');
        $this->assertDatabaseHas('memberships', [
            'pharmacy_id' => $id, 'user_id' => $owner->id, 'role' => 'owner', 'is_active' => true,
        ]);
    }

    public function test_admin_cannot_create_a_pharmacy_without_an_eligible_owner(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin, 'web');
        $path = '/api/v1/admin/pharmacies';
        $payload = $this->pharmacyData();
        $this->postJson($path, $payload)->assertUnprocessable()->assertJsonValidationErrors('owner_email');

        $inactive = User::factory()->create(['is_active' => false]);
        foreach ([$admin->email, $inactive->email, 'missing@example.test'] as $email) {
            $this->postJson($path, $payload + ['owner_email' => $email])
                ->assertUnprocessable()->assertJsonValidationErrors('owner_email');
        }
        $this->assertDatabaseMissing('pharmacies', ['license_no' => $payload['license_no']]);
    }

    public function test_admin_can_deactivate_an_owner_only_after_assigning_another_owner(): void
    {
        $this->actingAs($this->admin(), 'web');
        $owner = User::factory()->create();
        $replacement = User::factory()->create();
        $pharmacy = Pharmacy::create($this->pharmacyData());
        $owner->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $replacement->pharmacies()->attach($pharmacy->id, ['role' => 'staff', 'is_active' => true]);
        $customer = '/api/v1/admin/customers/'.$owner->id;
        $this->patchJson($customer, ['is_active' => false])->assertConflict();
        $this->assertTrue($owner->fresh()->is_active);

        $this->patchJson('/api/v1/admin/pharmacies/'.$pharmacy->id, ['owner_email' => $replacement->email])->assertOk();
        $this->patchJson($customer, ['is_active' => false])->assertOk()->assertJsonPath('data.is_active', false);
        $this->assertDatabaseHas('memberships', [
            'pharmacy_id' => $pharmacy->id, 'user_id' => $replacement->id, 'role' => 'owner', 'is_active' => true,
        ]);
    }

    public function test_pharmacy_validation_rejects_bad_phone_city_and_hours(): void
    {
        $this->actingAs($this->admin(), 'web');
        $payload = $this->pharmacyData() + ['owner_email' => User::factory()->create()->email];
        $this->postJson('/api/v1/admin/pharmacies', array_replace($payload, [
            'city' => 'Irbid',
            'phone' => '123',
            'opening_hours' => [['date' => '2026-12-01', 'opens_at' => '13:00', 'closes_at' => '09:00']],
        ]))->assertUnprocessable()->assertJsonValidationErrors(['phone', 'opening_hours.0.closes_at']);

        $this->postJson('/api/v1/admin/pharmacies', array_replace($payload, ['city' => 'Irbid']))
            ->assertUnprocessable()->assertJsonValidationErrors('city');

        $this->postJson('/api/v1/admin/pharmacies', $payload + ['opening_hours' => [
            ['date' => '2026-12-01', 'opens_at' => '09:00', 'closes_at' => '13:00'],
            ['date' => '2026-12-01', 'opens_at' => '12:00', 'closes_at' => '15:00'],
        ]])->assertUnprocessable()->assertJsonValidationErrors('opening_hours');
    }

    public function test_admin_can_manage_customers_without_deleting_owners(): void
    {
        $admin = $this->admin();
        $base = '/api/v1/admin/customers';
        $id = $this->actingAs($admin, 'web')->postJson($base, [
            'name' => 'Demo Customer',
            'email' => 'demo-customer@example.com',
            'password' => 'Password123',
        ])->assertCreated()->assertJsonMissingPath('data.password')->json('data.id');

        $this->getJson($base.'?search=Demo&status=active')->assertJsonPath('data.0.id', $id);
        $this->patchJson($base.'/'.$id, ['is_active' => false])->assertJsonPath('data.is_active', false);
        $this->getJson($base.'/'.$admin->id)->assertNotFound();

        $pharmacy = Pharmacy::create($this->pharmacyData());
        $membership = new Membership(['user_id' => $id, 'pharmacy_id' => $pharmacy->id]);
        $membership->role = MembershipRole::Owner;
        $membership->save();
        $this->getJson($base.'/'.$id)->assertJsonPath('data.memberships.0.role', 'owner');
        $this->deleteJson($base.'/'.$id)->assertConflict();
        $membership->delete();
        $this->deleteJson($base.'/'.$id)->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $id]);
    }

    public function test_customer_cannot_access_the_customer_management_api(): void
    {
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);

        $this->actingAs($customer, 'web')->getJson('/api/v1/admin/customers')->assertForbidden();
    }
}
