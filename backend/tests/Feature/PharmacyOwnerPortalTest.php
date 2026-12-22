<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PharmacyOwnerPortalTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1/pharmacy-operations';

    public function test_owner_lists_active_memberships_and_reads_only_own_reservations(): void
    {
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $owned = $this->pharmacy('Owned');
        $staff = $this->pharmacy('Staff');
        $inactive = $this->pharmacy('Inactive');
        $otherOwner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $owner->pharmacies()->attach($owned->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $owner->pharmacies()->attach($staff->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $owner->pharmacies()->attach($inactive->id, ['role' => MembershipRole::Owner->value, 'is_active' => false]);
        $other = $this->pharmacy('Other');
        $otherOwner->pharmacies()->attach($other->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);

        $mine = $this->reservation($owner, $owned, 'MINE');
        $theirs = $this->reservation($otherOwner, $other, 'THEIRS');

        $this->actingAs($owner, 'web')->getJson(self::API.'/pharmacies')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $owned->id);
        $this->getJson(self::API.'/reservations?pharmacy_id='.$owned->id)->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.code', $mine->code);
        $this->getJson(self::API.'/reservations?all_owned=1&view=pending_codes&per_page=500')
            ->assertOk()->assertExactJson([
                'data' => [['id' => $mine->id, 'code' => $mine->code, 'status' => 'pending']],
                'last_page' => 1,
            ]);
        $this->getJson(self::API.'/reservations?view=pending_codes&pharmacy_id='.$other->id)->assertForbidden();
        $this->getJson(self::API.'/reservations?all_owned=1&reference='.$mine->id)->assertOk()
            ->assertJsonPath('data.0.id', $mine->id)->assertJsonMissing(['code' => $theirs->code]);
        $this->getJson(self::API.'/reservations?all_owned=1&reference=abc')->assertUnprocessable();
        $this->getJson(self::API.'/inventory-items?all_owned=1&reference=abc')->assertUnprocessable();
        $this->getJson(self::API.'/reservations?all_owned=1&per_page=501')->assertUnprocessable();
        $early = $this->reservation($owner, $owned, 'EARLY');
        $early->forceFill(['response_deadline' => now()->addMinutes(5)])->save();
        $mine->forceFill(['response_deadline' => now()->addMinutes(30)])->save();
        $this->getJson(self::API.'/reservations?all_owned=1&view=priorities&today=1&per_page=5')
            ->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('data.0.id', $early->id);
        $this->getJson(self::API.'/reservations/'.$mine->id)->assertOk()
            ->assertJsonPath('data.code', $mine->code);
        $this->getJson(self::API.'/reservations?pharmacy_id='.$other->id)->assertForbidden();
        $this->getJson(self::API.'/reservations/'.$theirs->id)->assertForbidden();
        $this->getJson(self::API.'/reservations?pharmacy_id='.$other->id.'&include_priorities=1')->assertForbidden();
    }

    public function test_today_priorities_expose_document_availability_without_document_links(): void
    {
        Storage::fake('prescriptions');
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $customer = User::factory()->create();
        $pharmacy = $this->pharmacy('Priorities');
        $owner->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $prescription = Prescription::create(['user_id' => $customer->id, 'image_path' => 'tests/prescription.jpg', 'status' => 'uploaded']);
        Storage::disk('prescriptions')->put($prescription->image_path, 'test');
        $reservation = $this->reservation($customer, $pharmacy, 'PRIORITIES');
        $reservation->forceFill(['prescription_id' => $prescription->id, 'pickup_documents_required' => true])->save();
        $url = self::API.'/reservations?pharmacy_id='.$pharmacy->id;

        $this->actingAs($owner, 'web')->getJson($url)->assertOk()->assertJsonMissingPath('data.0.priority_documents');
        $this->getJson($url.'&include_priorities=1')->assertOk()->assertJsonMissingPath('data.0.priority_documents');
        $pharmacy->forceFill(['status' => 'active'])->save();
        $reservation->forceFill(['response_deadline' => now()->addMinutes(30)])->save();
        $this->getJson($url.'&include_priorities=1')->assertOk()
            ->assertJsonPath('data.0.priority_documents', ['prescription' => true, 'identity' => false])
            ->assertJsonMissingPath('data.0.prescription_image_url')
            ->assertJsonMissingPath('data.0.picker_id_image_url');
        Storage::disk('prescriptions')->delete($prescription->image_path);
        $this->getJson($url.'&include_priorities=1')->assertOk()
            ->assertJsonPath('data.0.priority_documents', ['prescription' => false, 'identity' => false]);
        $this->travelTo($reservation->response_deadline);
        $this->getJson($url.'&include_priorities=1')->assertOk()->assertJsonMissingPath('data.0.priority_documents');
    }

    public function test_owned_pharmacies_require_an_active_owner_account(): void
    {
        $path = self::API.'/pharmacies';
        $this->getJson($path)->assertUnauthorized();
        $customer = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);
        $inactiveOwner = User::factory()->create(['is_active' => false, 'platform_role' => PlatformRole::Customer]);
        $inactiveOwner->pharmacies()->attach($this->pharmacy('Inactive owner')->id, [
            'role' => MembershipRole::Owner->value, 'is_active' => true,
        ]);

        foreach ([$customer, $admin, $inactiveOwner] as $user) {
            $this->actingAs($user, 'web')->getJson($path)->assertForbidden();
        }
    }

    public function test_customer_can_apply_to_own_a_pharmacy_without_approving_it(): void
    {
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $registration = '/api/v1/pharmacies';
        $payload = [
            'name_en' => 'Owner Application Pharmacy', 'name_ar' => 'صيدلية المالك',
            'license_no' => 'OWNER-APPLICATION', 'address' => 'Test address', 'city' => 'Amman', 'governorate' => 'Amman',
            'phone' => '079 123 4567', 'latitude' => 31.95, 'longitude' => 35.91,
            'opening_hours' => [['day' => 'monday', 'opens_at' => '09:00', 'closes_at' => '17:00']],
        ];
        $this->withoutVite();
        $this->postJson($registration, $payload)->assertUnauthorized();
        $this->actingAs($owner, 'web')->postJson($registration, $payload + ['status' => 'active'])
            ->assertUnprocessable()->assertJsonValidationErrors('status');
        $this->postJson($registration, array_replace($payload, ['city' => 'Irbid']))
            ->assertUnprocessable()->assertJsonValidationErrors('city');
        $this->postJson($registration, Arr::except($payload, ['latitude']))
            ->assertUnprocessable()->assertJsonValidationErrors('latitude');
        $this->assertDatabaseMissing('pharmacies', ['license_no' => $payload['license_no']]);

        // The validation requests share the pharmacy registration rate limit.
        $this->travel(61)->seconds();
        $this->postJson($registration, $payload)
            ->assertCreated()->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.governorate', 'Amman')->assertJsonPath('data.phone', '+962791234567');

        $pharmacy = Pharmacy::where('license_no', 'OWNER-APPLICATION')->sole();
        $profile = '/pharmacies/'.$pharmacy->id;
        $this->getJson(self::API.'/pharmacies')->assertOk()
            ->assertJsonPath('data.0.id', $pharmacy->id)->assertJsonPath('data.0.status', 'pending');
        $this->assertDatabaseHas('memberships', ['pharmacy_id' => $pharmacy->id, 'user_id' => $owner->id, 'role' => 'owner']);
        $this->assertDatabaseHas('audit_logs', ['subject_id' => $pharmacy->id, 'actor_id' => $owner->id, 'action' => 'pharmacy.registered']);

        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);

        $this->app['auth']->forgetGuards();
        $this->get($profile)->assertNotFound();
        $this->actingAs($admin, 'web')->withServerVariables(['REMOTE_ADDR' => '192.0.2.10'])
            ->postJson($registration, $payload)->assertForbidden();
        $this->postJson('/api/v1/admin/pharmacies/'.$pharmacy->id.'/approve')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->get($profile)->assertOk();

        $this->actingAs($owner, 'web')->getJson(self::API.'/pharmacies')
            ->assertOk()->assertJsonPath('data.0.status', 'active');
    }

    public function test_owner_can_update_only_their_pharmacy_details_and_hours(): void
    {
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owned = $this->pharmacy('Owned details');
        $owned->forceFill(['status' => PharmacyStatus::Active])->save();
        $other = $this->pharmacy('Other details');
        $staff = $this->pharmacy('Staff details');
        $inactive = $this->pharmacy('Inactive details');
        $owner->pharmacies()->attach($owned->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $owner->pharmacies()->attach($staff->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $owner->pharmacies()->attach($inactive->id, ['role' => MembershipRole::Owner->value, 'is_active' => false]);
        $path = self::API.'/pharmacies/'.$owned->id;

        $this->getJson($path)->assertUnauthorized();
        $this->actingAs($owner, 'sanctum')->getJson($path)
            ->assertOk()->assertJsonPath('data.license_no', $owned->license_no);
        $this->patchJson($path, ['status' => 'active', 'license_no' => 'OTHER-LICENSE'])
            ->assertUnprocessable()->assertJsonValidationErrors(['status', 'license_no']);
        $this->patchJson($path, ['opening_hours' => [
            ['day' => 'monday', 'opens_at' => '09:00', 'closes_at' => '12:00'],
            ['day' => 'monday', 'opens_at' => '11:00', 'closes_at' => '13:00'],
        ]])->assertUnprocessable()->assertJsonValidationErrors('opening_hours');

        $hours = [
            ['day' => 'monday', 'opens_at' => '10:00', 'closes_at' => '18:00'],
            ['date' => '2026-12-24', 'opens_at' => '10:00', 'closes_at' => '14:00'],
        ];
        $review = $this->patchJson($path, ['phone' => '079 222 3456', 'address' => 'Updated address', 'opening_hours' => $hours])
            ->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');
        $this->getJson($path)->assertOk()->assertJsonPath('data.address', 'Amman');
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->actingAs($admin, 'sanctum')->postJson('/api/v1/admin/review-requests/'.$review.'/approve')->assertOk()
            ->assertJsonPath('data.current_approved_data.phone', '+962792223456');
        $this->actingAs($owner, 'sanctum')->getJson($path)->assertOk()->assertJsonPath('data.address', 'Updated address')
            ->assertJsonPath('data.opening_hours', $hours);
        $this->assertDatabaseHas('audit_logs', ['subject_id' => $owned->id, 'actor_id' => $admin->id, 'action' => 'pharmacy.updated']);

        foreach ([$other, $staff, $inactive] as $pharmacy) {
            $denied = self::API.'/pharmacies/'.$pharmacy->id.'?pharmacy_id='.$owned->id;
            $this->getJson($denied)->assertForbidden();
            $this->patchJson($denied, ['address' => 'Denied update'])->assertForbidden();
            $this->assertSame('Amman', $pharmacy->refresh()->address);
        }
    }

    public function test_owner_profile_changes_only_the_signed_in_account(): void
    {
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer, 'password' => 'Owner-before1!']);
        $other = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $admin = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Admin]);
        $pharmacy = $this->pharmacy('Profile');
        $other->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $path = self::API.'/profile';

        $this->postJson($path, ['name' => 'Owner profile'])->assertUnauthorized();
        $this->actingAs($other, 'web')->postJson($path, ['name' => 'Staff account'])->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->postJson($path, ['name' => 'Admin account'])->assertForbidden();

        $owner->pharmacies()->attach($pharmacy->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        $disk = Storage::fake('local');
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=');
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->postJson('/api/v1/admin/profile', ['name' => 'No admin access'])->assertForbidden();

        $updated = $this->post($path, [
            'name' => 'Updated Owner', 'user_id' => $other->id, 'pharmacy_id' => 999999, 'platform_role' => 'admin',
            'avatar' => UploadedFile::fake()->createWithContent('owner.png', $bytes),
        ], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('data.id', $owner->id)
            ->assertJsonPath('data.name', 'Updated Owner')->assertJsonPath('data.platform_role', 'customer');
        $this->assertSame($other->name, $other->fresh()->name);
        $this->assertSame('Profile', $pharmacy->fresh()->name_en);
        $disk->assertExists($owner->fresh()->avatar_path);
        $avatar = $updated->json('data.avatar_url');
        $this->assertStringStartsWith($path.'/avatar?', $avatar);
        $this->assertSame($bytes, $this->get($avatar)->assertOk()->streamedContent());
        $this->assertSame($bytes, $this->get($updated->json('data.avatar_original_url'))->assertOk()->streamedContent());

        $passwords = ['password' => 'Owner-after1!', 'password_confirmation' => 'Owner-after1!'];
        $this->patchJson($path.'/password', ['current_password' => 'wrong'] + $passwords)
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->patchJson($path.'/password', ['current_password' => 'Owner-before1!'] + $passwords)->assertNoContent();
        $this->assertTrue(Hash::check('Owner-after1!', $owner->fresh()->password));

        $owner->pharmacies()->updateExistingPivot($pharmacy->id, ['is_active' => false]);
        $this->getJson($avatar)->assertForbidden();
    }

    public function test_owner_directory_filters_sorts_and_paginates_only_owned_pharmacies(): void
    {
        $owner = User::factory()->create(['is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $path = self::API.'/pharmacies/directory';
        $this->getJson($path)->assertUnauthorized();
        $first = $this->pharmacy('Alpha');
        $first->forceFill(['status' => 'active', 'name_ar' => 'صيدلية ألفا'])->save();
        $owner->pharmacies()->attach($first->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        foreach (['Beta', 'Delta', 'Epsilon', 'Gamma', 'Zeta'] as $name) {
            $site = $this->pharmacy($name);
            $site->forceFill(['city' => 'Irbid', 'governorate' => 'Irbid'])->save();
            $owner->pharmacies()->attach($site->id, ['role' => MembershipRole::Owner->value, 'is_active' => true]);
        }
        $other = $this->pharmacy('Alpha staff');
        $other->forceFill(['status' => 'active', 'name_ar' => 'صيدلية ألفا الخاصة'])->save();
        $owner->pharmacies()->attach($other->id, ['role' => MembershipRole::Staff->value, 'is_active' => true]);
        $inactive = $this->pharmacy('Alpha inactive');
        $owner->pharmacies()->attach($inactive->id, ['role' => MembershipRole::Owner->value, 'is_active' => false]);

        $this->actingAs($owner, 'web')->getJson($path.'?sort=name&direction=asc&per_page=5')
            ->assertOk()->assertJsonCount(5, 'data')->assertJsonPath('meta.total', 6)->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.name_en', 'Alpha')->assertJsonPath('data.0.license_no', $first->license_no)
            ->assertJsonMissingPath('data.0.memberships');
        $this->getJson($path.'?sort=name&direction=asc&per_page=5&page=2')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.name_en', 'Zeta');
        $this->getJson($path.'?search=OWNER-Alpha&status=active&governorate=Amman')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->getJson($path.'?search='.urlencode('صيدلية ألفا'))->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $first->id);
        $this->getJson($path.'?status=pending&governorate=Irbid')->assertOk()->assertJsonPath('meta.total', 5);
        $this->getJson($path.'?governorate=Unknown&status=unknown&per_page=2')
            ->assertUnprocessable()->assertJsonValidationErrors(['governorate', 'status']);
        $this->getJson($path.'?sort=members')->assertUnprocessable()->assertJsonValidationErrors('sort');
    }

    public function test_quick_search_respects_memberships_and_supports_arabic_reservation_numbers(): void
    {
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $owned = $this->pharmacy('North');
        $other = $this->pharmacy('South');
        $owner->pharmacies()->attach($owned->id, ['role' => 'owner', 'is_active' => true]);
        $mine = $this->reservation($customer, $owned, 'BOOK123');
        $theirs = $this->reservation($customer, $other, 'BOOK456');
        $ownerSearch = self::API.'/quick-search?q=';
        $adminSearch = '/api/v1/admin/quick-search?q=';

        $this->getJson($ownerSearch.'BOOK')->assertUnauthorized();
        $this->actingAs($customer, 'web')->getJson($ownerSearch.'BOOK')->assertForbidden();
        $this->getJson($adminSearch.'BOOK')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->getJson($ownerSearch.'BOOK')->assertOk()
            ->assertJsonCount(1, 'data.reservations')->assertJsonPath('data.reservations.0.id', $mine->id)
            ->assertJsonMissingPath('data.customers');
        $this->getJson($ownerSearch.rawurlencode('BOOK١٢٣'))->assertOk()->assertJsonPath('data.reservations.0.id', $mine->id);
        $this->getJson($ownerSearch.'South')->assertOk()->assertJsonCount(0, 'data.pharmacies');
        $this->getJson($adminSearch.'BOOK')->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->getJson($adminSearch.'BOOK')->assertOk()->assertJsonCount(2, 'data.reservations');
        $this->getJson($adminSearch.'South')->assertOk()->assertJsonPath('data.pharmacies.0.id', $other->id);
        $this->getJson($adminSearch.'BOOK456')->assertOk()->assertJsonPath('data.reservations.0.id', $theirs->id);
    }

    private function pharmacy(string $name): Pharmacy
    {
        return Pharmacy::create([
            'name_en' => $name, 'name_ar' => $name, 'license_no' => 'OWNER-'.$name,
            'address' => 'Amman', 'city' => 'Amman', 'governorate' => 'Amman',
            'latitude' => 31.95, 'longitude' => 35.91,
        ]);
    }

    private function reservation(User $user, Pharmacy $pharmacy, string $code): Reservation
    {
        return Reservation::create([
            'code' => $code, 'user_id' => $user->id, 'pharmacy_id' => $pharmacy->id, 'idempotency_key' => $code, 'status' => 'pending',
        ]);
    }
}
