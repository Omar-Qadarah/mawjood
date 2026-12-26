<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\InsuranceCompany;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\UploadedFile;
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

    public function test_admin_insurance_directory_filters_and_shows_associated_pharmacies(): void
    {
        $active = InsuranceCompany::create(['name' => 'Alpha Insurance', 'is_active' => true]);
        $inactive = InsuranceCompany::create(['name' => 'Beta Insurance %', 'is_active' => false]);
        $pharmacy = Pharmacy::create($this->pharmacyData());
        $pharmacy->insuranceCompanies()->attach($inactive);
        $base = '/api/v1/admin/insurance-companies';
        $this->getJson("$base/$inactive->id")->assertUnauthorized();

        $this->actingAs($this->admin(), 'web');
        $this->getJson("$base?sort=status&direction=asc&per_page=10")->assertOk()
            ->assertJsonPath('per_page', 10)->assertJsonPath('data.0.id', $inactive->id)
            ->assertJsonPath('data.1.id', $active->id);
        $this->getJson("$base?status=active")->assertOk()->assertJsonPath('per_page', 20)
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $active->id);
        $this->getJson("$base?status=inactive&search=%25")->assertOk()
            ->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $inactive->id);
        $this->getJson("$base?status=active&search=Beta")->assertOk()->assertJsonPath('total', 0);
        $this->getJson("$base?status=missing")->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->getJson("$base/$inactive->id")->assertOk()->assertJsonPath('data.is_active', false)
            ->assertJsonCount(1, 'data.pharmacies')
            ->assertJsonPath('data.pharmacies.0', $pharmacy->only(['id', 'name_ar', 'name_en']));
        $this->getJson("$base/$active->id")->assertOk()->assertJsonPath('data.pharmacies', []);
        $this->getJson("$base/999999999")->assertNotFound();
        $this->getJson('/api/v1/insurance-companies')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $active->id);

        $this->app['auth']->forgetGuards();
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($customer, 'web')->getJson("$base/$inactive->id")->assertForbidden();
    }

    public function test_admin_can_save_bilingual_insurance_names_and_status(): void
    {
        $this->actingAs($this->admin(), 'web');
        $base = '/api/v1/admin/insurance-companies';
        $legacy = $this->postJson($base, ['name' => 'شركة قديمة'])->assertCreated()
            ->assertJsonPath('data.is_active', true)->json('data.id');
        $names = ['name_ar' => 'تأمين الأفق', 'name_en' => 'Horizon Insurance'];
        $created = $this->postJson($base, $names + ['is_active' => false])->assertCreated()
            ->assertJsonPath('data.name', 'Horizon Insurance')
            ->assertJsonPath('data.name_ar', $names['name_ar'])
            ->assertJsonPath('data.name_en', $names['name_en'])
            ->assertJsonPath('data.is_active', false)->json('data.id');

        foreach ($names as $name) {
            $this->getJson($base.'?'.http_build_query(['search' => $name, 'status' => 'inactive']))
                ->assertOk()->assertJsonPath('data.0.id', $created);
        }
        $this->getJson("$base?sort=name_en&direction=desc")->assertOk();
        $this->getJson("$base?sort=name_ar&direction=asc")->assertOk();
        $this->getJson('/api/v1/insurance-companies')->assertJsonMissing(['id' => $created]);
        $this->postJson($base, ['name_ar' => 'Horizon', 'name_en' => 'الأفق'])
            ->assertUnprocessable()->assertJsonValidationErrors(['name_ar', 'name_en']);
        $this->postJson($base, ['name_en' => 'Partial Insurance'])
            ->assertUnprocessable()->assertJsonValidationErrors('name_ar');
        $this->postJson($base, ['name_ar' => $names['name_ar'], 'name_en' => 'Different English Name'])
            ->assertUnprocessable()->assertJsonValidationErrors('name_ar');
        $this->patchJson("$base/$created", ['name_ar' => 'تأمين المدى'])
            ->assertUnprocessable()->assertJsonValidationErrors('name_en');
        $this->patchJson("$base/$created", $names + ['is_active' => true])->assertOk()->assertJsonPath('data.is_active', true);
        $this->getJson('/api/v1/insurance-companies')->assertJsonFragment(['id' => $created, 'name' => $names['name_en']]);

        $this->patchJson("$base/$legacy", ['name_ar' => 'تأمين الندى', 'name_en' => 'Dew Insurance', 'is_active' => false])
            ->assertOk()->assertJsonPath('data.name', 'تأمين الندى')->assertJsonPath('data.name_en', 'Dew Insurance');
        $this->patchJson("$base/$legacy", ['name' => 'تأمين الندى الجديد'])->assertOk()
            ->assertJsonPath('data.name_ar', 'تأمين الندى الجديد')->assertJsonPath('data.name_en', 'Dew Insurance')
            ->assertJsonPath('data.is_active', false);
        $this->assertDatabaseHas('insurance_companies', [
            'id' => $legacy, 'name_ar' => 'تأمين الندى الجديد', 'name_en' => 'Dew Insurance', 'is_active' => false,
        ]);

        $this->app['auth']->forgetGuards();
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($customer, 'web')->postJson($base, $names)->assertForbidden();
        $this->patchJson("$base/$created", ['is_active' => false])->assertForbidden();
    }

    public function test_admin_directory_can_read_approved_photos_and_insurance_details(): void
    {
        Storage::fake('local');
        $owner = User::factory()->create();
        $admin = $this->admin();
        $id = $this->actingAs($admin, 'web')->postJson('/api/v1/admin/pharmacies', $this->pharmacyData() + [
            'owner_email' => $owner->email,
            'status' => 'pending',
        ])->assertCreated()->json('data.id');

        $site = Pharmacy::findOrFail($id);
        $image = file_get_contents(public_path('mawjood-tab.png'));
        Storage::disk('local')->put('test/pharmacy-profile.png', $image);
        $site->forceFill(['profile_photo_path' => 'test/pharmacy-profile.png'])->save();
        $insurer = InsuranceCompany::create(['name' => 'Directory QA Insurer', 'is_active' => true]);
        $site->insuranceCompanies()->attach($insurer);
        $url = "/api/v1/admin/pharmacies/$id/photos/profile";

        $this->getJson("/api/v1/admin/pharmacies/$id")->assertOk()
            ->assertJsonPath('data.profile_photo_url', $url)
            ->assertJsonPath('data.insurance_companies.0.name', $insurer->name)
            ->assertJsonMissingPath('data.profile_photo_path');
        $this->get($url)->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff')->assertStreamedContent($image);
        $this->getJson("/api/v1/admin/pharmacies/$id/photos/cover")->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->getJson($url)->assertForbidden();
    }

    public function test_admin_can_save_pharmacy_media_and_insurers_in_the_same_request(): void
    {
        Storage::fake('local');
        $owner = User::factory()->create();
        $insurer = InsuranceCompany::create(['name' => 'Active insurer', 'is_active' => true]);
        $inactive = InsuranceCompany::create(['name' => 'Inactive insurer', 'is_active' => false]);
        $file = UploadedFile::fake()->createWithContent('logo.png', file_get_contents(public_path('mawjood-tab.png')));
        $base = '/api/v1/admin/pharmacies';
        $id = $this->actingAs($this->admin(), 'web')->post($base, $this->pharmacyData() + [
            'owner_email' => $owner->email, 'profile_photo' => $file,
            'insurer_ids' => [$insurer->id],
        ], ['Accept' => 'application/json'])->assertCreated()->json('data.id');
        $site = Pharmacy::findOrFail($id);
        Storage::disk('local')->assertExists($site->profile_photo_path);
        $site->insuranceCompanies()->attach($inactive);
        $this->patchJson("$base/$id", [
            'address' => 'Updated address', 'remove_profile_photo' => true, 'insurer_ids' => [],
        ])->assertOk()->assertJsonPath('data.address', 'Updated address');
        $this->getJson("$base/$id")->assertOk()->assertJsonPath('data.profile_photo_url', null)->assertJsonCount(0, 'data.insurance_companies');
        $this->assertSame([$inactive->id], $site->insuranceCompanies()->pluck('insurance_companies.id')->all());
        $cover = UploadedFile::fake()->createWithContent('cover.png', file_get_contents(public_path('mawjood-tab.png')));
        $this->post("$base/$id", ['_method' => 'PATCH', 'cover_photo' => $cover], ['Accept' => 'application/json'])->assertOk();
        $this->getJson("$base/$id")->assertOk()->assertJsonPath('data.cover_photo_url', "$base/$id/photos/cover");
        Storage::disk('local')->assertExists($site->fresh()->cover_photo_path);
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

    public function test_deactivation_revokes_the_customers_existing_access(): void
    {
        config(['session.driver' => 'database']);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        DB::table('sessions')->insert(['id' => 'old-session', 'user_id' => $customer->id, 'payload' => '', 'last_activity' => time()]);
        DB::table('password_reset_tokens')->insert(['email' => $customer->email, 'token' => 'test', 'created_at' => now()]);
        DB::table('personal_access_tokens')->insert([
            'tokenable_type' => $customer->getMorphClass(), 'tokenable_id' => $customer->id,
            'name' => 'test', 'token' => hash('sha256', 'test-access'),
        ]);
        \App\Models\PushSubscription::create([
            'endpoint_hash' => hash('sha256', 'test-device'), 'user_id' => $customer->id,
            'session_hash' => hash('sha256', 'old-session'), 'subscription' => [], 'language' => 'en',
        ]);

        $this->actingAs($this->admin(), 'web')->patchJson('/api/v1/admin/customers/'.$customer->id, [
            'is_active' => false,
        ])->assertOk();
        $this->assertNull($customer->fresh()->remember_token);
        $this->assertDatabaseMissing('sessions', ['id' => 'old-session']);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $customer->email]);
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $customer->id, 'tokenable_type' => $customer->getMorphClass()]);
        $this->assertDatabaseMissing('push_subscriptions', ['user_id' => $customer->id]);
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

    public function test_admin_customer_directory_filters_and_reads_paginated_booking_summaries(): void
    {
        $active = User::factory()->create(['name' => 'عميل تجريبي', 'email' => 'directory+client@example.test', 'is_active' => true,
            'created_at' => '2026-12-08 01:30:00']);
        $inactive = User::factory()->create(['name' => 'Inactive customer', 'is_active' => false, 'created_at' => '2026-12-07 01:30:00']);
        $anonymous = User::factory()->create(['name' => 'Anonymized customer', 'email' => null, 'is_active' => false, 'anonymized_at' => now()]);
        $pharmacy = Pharmacy::create($this->pharmacyData());
        foreach (range(1, 11) as $index) {
            Reservation::create([
                'code' => 'CUST-'.$index, 'user_id' => $active->id, 'pharmacy_id' => $pharmacy->id,
                'status' => 'confirmed', 'idempotency_key' => 'directory-'.$index,
                'customer_note' => 'Private detail excluded from directory',
            ]);
        }
        Reservation::create([
            'code' => 'CUST-OTHER', 'user_id' => $inactive->id, 'pharmacy_id' => $pharmacy->id,
            'status' => 'completed', 'idempotency_key' => 'directory-other',
        ]);

        $base = '/api/v1/admin/customers';
        $this->actingAs($this->admin(), 'web');
        foreach (['عميل', 'directory+client'] as $search) {
            $this->getJson($base.'?'.http_build_query(['search' => $search, 'status' => 'active']))
                ->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $active->id);
        }
        $this->getJson("$base?status=inactive")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $inactive->id);
        $this->getJson("$base?status=anonymized")->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $anonymous->id)->assertJsonPath('data.0.email', null);
        $this->getJson("$base?sort=joined&direction=asc")->assertOk()->assertJsonPath('data.0.id', $inactive->id);
        $this->getJson("$base?search=%25")->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson("$base/$active->id")->assertOk()->assertJsonPath('reservations.total', 11)
            ->assertJsonCount(10, 'reservations.data')->assertJsonPath('reservations.data.0.pharmacy.name_ar', $pharmacy->name_ar)
            ->assertJsonPath('reservations.data.0.status', 'confirmed')
            ->assertJsonMissingPath('reservations.data.0.customer_note')
            ->assertJsonMissingPath('reservations.data.0.user_id');
        $this->getJson("$base/$active->id?reservation_page=2")->assertOk()
            ->assertJsonPath('reservations.current_page', 2)->assertJsonCount(1, 'reservations.data');
        $this->getJson("$base/$anonymous->id")->assertOk()->assertJsonPath('reservations.total', 0);
        $this->getJson("$base/$active->id?reservation_page=0")->assertUnprocessable()->assertJsonValidationErrors('reservation_page');

        $this->app['auth']->forgetGuards();
        $this->actingAs($active, 'web')->getJson("$base/$active->id")->assertForbidden();
    }

    public function test_admin_customer_form_creates_login_credentials_and_keeps_them_on_edit(): void
    {
        $this->actingAs($this->admin(), 'web');
        $base = '/api/v1/admin/customers';
        $details = ['name' => 'عميل الاختبار', 'email' => 'Create-Client@Example.test', 'is_active' => false];
        $this->postJson($base, $details)->assertUnprocessable()->assertJsonValidationErrors('password');
        $password = 'ExamplePass123';
        $id = $this->postJson($base, $details + ['password' => $password])->assertCreated()
            ->assertJsonPath('data.email', 'create-client@example.test')
            ->assertJsonPath('data.is_active', false)
            ->assertJsonMissingPath('data.password')->json('data.id');

        $hash = User::findOrFail($id)->password;
        $this->assertTrue(Hash::check($password, $hash));
        $this->postJson($base, $details + ['password' => $password])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->patchJson("$base/$id", ['name' => 'Updated Customer', 'email' => 'Updated-Client@Example.test', 'is_active' => true])
            ->assertOk()->assertJsonPath('data.name', 'Updated Customer')
            ->assertJsonPath('data.email', 'updated-client@example.test')->assertJsonPath('data.is_active', true)
            ->assertJsonMissingPath('data.password');
        $this->getJson("$base/$id")->assertOk()->assertJsonPath('data.email', 'updated-client@example.test');
        $this->assertSame($hash, User::findOrFail($id)->password);
        $this->app['auth']->forgetGuards();
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Referer', 'http://localhost/login')
            ->postJson('/api/v1/auth/login', ['email' => 'updated-client@example.test', 'password' => $password])
            ->assertOk()->assertJsonPath('data.id', $id);
    }

    public function test_customer_cannot_access_the_customer_management_api(): void
    {
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);

        $this->actingAs($customer, 'web')->getJson('/api/v1/admin/customers')->assertForbidden();
    }
}
