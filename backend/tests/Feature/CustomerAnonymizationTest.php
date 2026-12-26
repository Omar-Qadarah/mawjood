<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerAnonymizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_anonymizes_a_customer_and_preserves_history(): void
    {
        config(['session.driver' => 'database']);
        Storage::fake('local');
        Storage::disk('local')->put('admin-avatars/cropped.png', 'cropped photo');
        Storage::disk('local')->put('admin-avatars/original.png', 'original photo');
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $customer->forceFill([
            'google_id' => 'test-google-id', 'phone' => '+962792223456', 'phone_verified_at' => now(),
            'avatar_path' => 'admin-avatars/cropped.png', 'avatar_original_path' => 'admin-avatars/original.png',
            'avatar_crop_settings' => ['zoom' => 2],
        ])->save();
        $customer->savedAddress()->create([
            'city' => 'Amman', 'street' => 'Demo street', 'building' => '12', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $pharmacy = Pharmacy::create([
            'name_ar' => 'صيدلية', 'name_en' => 'History Pharmacy', 'license_no' => 'ANON-HISTORY',
            'address' => 'Test Address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $favorite = ['user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id];
        DB::table('favorites')->insert($favorite);
        $customer->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $reservation = Reservation::create([
            'user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id,
            'code' => 'ANONHIST01', 'idempotency_key' => 'anonymization-history', 'status' => 'pending',
        ]);
        $previous = AuditLog::forceCreate([
            'actor_id' => $customer->id, 'action' => 'reservation.created', 'subject_type' => Reservation::class,
            'subject_id' => $reservation->id, 'created_at' => now(),
        ]);
        $previousCustomerUpdate = AuditLog::forceCreate([
            'actor_id' => $admin->id, 'action' => 'customer.updated', 'subject_type' => User::class,
            'subject_id' => $customer->id, 'created_at' => now(),
            'old_values' => ['name' => 'Previous customer name', 'email' => 'previous@example.test', 'is_active' => false],
            'new_values' => ['name' => $customer->name, 'email' => $customer->email, 'email_changed' => true, 'is_active' => true],
        ]);
        DB::table('password_reset_tokens')->insert(['email' => $customer->email, 'token' => 'stored-token']);
        DB::table('sessions')->insert(['id' => 'old-customer-session', 'user_id' => $customer->id, 'payload' => '', 'last_activity' => time()]);
        DB::table('personal_access_tokens')->insert([
            'tokenable_type' => $customer->getMorphClass(), 'tokenable_id' => $customer->id,
            'name' => 'test', 'token' => hash('sha256', 'old-customer-token'),
        ]);

        $path = '/api/v1/admin/customers/'.$customer->id;
        $this->postJson($path.'/anonymize')->assertUnauthorized();
        $this->actingAs($customer, 'web')->postJson($path.'/anonymize')->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->actingAs($admin, 'web')->postJson('/api/v1/admin/customers/'.$admin->id.'/anonymize')->assertNotFound();
        $this->postJson($path.'/anonymize')->assertConflict();
        $this->assertNull($customer->fresh()->anonymized_at);
        $this->assertDatabaseHas('favorites', $favorite);
        User::factory()->create()->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
        $result = $this->postJson($path.'/anonymize')->assertOk()
            ->assertJsonPath('data.id', $customer->id)->assertJsonPath('data.name', 'Anonymized customer')
            ->assertJsonPath('data.email', null)->assertJsonPath('data.is_active', false)->assertJsonPath('data.memberships_count', 1);
        $this->assertNotNull($result->json('data.anonymized_at'));
        $this->postJson($path.'/anonymize')->assertOk()
            ->assertJsonPath('data.anonymized_at', $result->json('data.anonymized_at'));
        $this->patchJson($path, ['is_active' => true])->assertConflict();
        $this->deleteJson($path)->assertConflict();

        $email = $customer->email;
        $customer->refresh();
        foreach (['email', 'email_verified_at', 'phone', 'phone_verified_at', 'google_id', 'password', 'remember_token',
            'avatar_path', 'avatar_original_path', 'avatar_crop_settings'] as $field) {
            $this->assertNull($customer->{$field}, $field);
        }
        Storage::disk('local')->assertMissing(['admin-avatars/cropped.png', 'admin-avatars/original.png']);
        $this->assertDatabaseMissing('favorites', $favorite);
        $this->assertDatabaseMissing('customer_addresses', ['user_id' => $customer->id]);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $email]);
        $this->assertDatabaseMissing('sessions', ['id' => 'old-customer-session']);
        $this->assertDatabaseMissing('personal_access_tokens', ['tokenable_id' => $customer->id, 'tokenable_type' => User::class]);
        $this->assertDatabaseHas('reservations', ['id' => $reservation->id, 'user_id' => $customer->id, 'status' => 'pending']);
        $this->assertDatabaseHas('audit_logs', ['id' => $previous->id, 'actor_id' => $customer->id]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'customer.anonymized', 'actor_id' => $admin->id, 'subject_id' => $customer->id,
            'subject_type' => User::class,
        ]);
        $audit = AuditLog::where('action', 'customer.anonymized')->sole();
        $this->assertSame(['identity_state' => 'identified'], $audit->old_values);
        $this->assertSame(['identity_state' => 'anonymized'], $audit->new_values);
        $this->assertSame([
            ['field' => 'identity_state', 'before' => 'identified', 'after' => 'anonymized'],
        ], AuditActivity::changes($audit));
        $previousCustomerUpdate->refresh();
        $this->assertSame(['is_active' => false], $previousCustomerUpdate->old_values);
        $this->assertSame(['is_active' => true], $previousCustomerUpdate->new_values);

        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->getJson('/api/v1/pharmacy-operations/pharmacies')->assertUnauthorized();
        $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => 'password'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
    }
}
