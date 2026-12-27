<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class CustomerPrivacyTest extends TestCase
{
    use RefreshDatabase;

    private const CUSTOMERS = '/api/v1/admin/customers';

    private function admin(): User
    {
        return User::factory()->create(['platform_role' => 'admin', 'is_active' => true]);
    }

    private function customer(): User
    {
        return User::factory()->create(['platform_role' => 'customer', 'is_active' => true]);
    }

    public function test_deleting_an_unlinked_account_removes_photos_tokens_and_audit_identity(): void
    {
        Storage::fake('local');
        $this->actingAs($this->admin(), 'web');
        $id = $this->postJson(self::CUSTOMERS, [
            'name' => 'Private Name', 'email' => 'private@example.test', 'password' => 'TestAccount123!',
        ])->assertCreated()->json('data.id');
        $photos = ['customer-avatars/a.png', 'customer-avatars/b.png'];
        foreach ($photos as $photo) {
            Storage::disk('local')->put($photo, 'test');
        }
        User::findOrFail($id)->forceFill(['avatar_path' => $photos[0], 'avatar_original_path' => $photos[1]])->save();
        DB::table('password_reset_tokens')->insert(['email' => 'private@example.test', 'token' => 'test']);
        $this->deleteJson(self::CUSTOMERS.'/'.$id)->assertNoContent();
        Storage::disk('local')->assertMissing($photos);
        $this->assertDatabaseMissing('users', ['id' => $id]);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => 'private@example.test']);
        $events = AuditLog::where('subject_type', User::class)->where('subject_id', $id)->get();
        $this->assertCount(2, $events);
        foreach ($events as $event) {
            foreach ([$event->old_values, $event->new_values] as $snapshot) {
                $this->assertSame([], array_intersect(['name', 'email'], array_keys($snapshot ?? [])));
            }
        }
    }

    public function test_replacing_email_clears_previous_verification_link_and_recovery_credentials(): void
    {
        $customer = $this->customer();
        $customer->forceFill(['google_id' => 'google-test', 'email_verified_at' => now()])->save();
        $url = self::CUSTOMERS.'/'.$customer->id;
        $old = $customer->email;
        DB::table('password_reset_tokens')->insert(['email' => $old, 'token' => 'old']);
        $this->actingAs($this->admin(), 'web')->patchJson($url, ['name' => 'Updated'])->assertOk();
        $this->assertNotNull($customer->refresh()->email_verified_at);
        $this->patchJson($url, ['password' => str_repeat('ع', 36).'1'])->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->patchJson($url, ['email' => 'new-client@example.test'])->assertOk();
        $this->assertNull($customer->refresh()->email_verified_at);
        $this->assertNull($customer->google_id);
        $this->assertNull($customer->remember_token);
        $this->assertDatabaseMissing('password_reset_tokens', ['email' => $old]);
    }

    public function test_unsettled_checkout_and_refund_block_closure_and_preserve_history(): void
    {
        $customer = $this->customer();
        $pharmacy = Pharmacy::create([
            'name_ar' => 'صيدلية', 'name_en' => 'Privacy Pharmacy', 'license_no' => 'PRIVACY-1',
            'address' => 'Demo', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $booking = Reservation::create([
            'user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id, 'code' => 'PRIVACY001',
            'status' => 'expired', 'idempotency_key' => 'privacy-check', 'subtotal' => '3.000',
            'service_fee' => '0.150', 'pricing_currency' => 'JOD',
        ]);
        $payment = $booking->sandboxPayment()->create([
            'checkout_key' => Str::uuid()->toString(), 'usd_cents' => 444, 'expires_at' => now()->addMinutes(5),
        ]);
        $path = self::CUSTOMERS.'/'.$customer->id.'/anonymize';
        $this->actingAs($this->admin(), 'web')->postJson($path)->assertConflict();
        $payment->forceFill(['paid_at' => now(), 'expires_at' => now()->subMinute()])->save();
        foreach ([null, 'failed', 'canceled', 'partial', 'pending', 'requires_action'] as $state) {
            $payment->forceFill(['expiry_refund_status' => $state])->save();
            $this->postJson($path)->assertConflict();
            $this->assertNull($customer->refresh()->anonymized_at);
        }
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->deleteJson('/api/v1/customer/profile', ['current_password' => 'password'])->assertConflict();
        $payment->forceFill(['expiry_refund_status' => 'succeeded'])->save();
        $this->deleteJson('/api/v1/customer/profile', ['current_password' => 'password'])->assertNoContent();
        $this->assertNotNull($customer->refresh()->anonymized_at);
        $this->assertSame('3.000', $booking->refresh()->subtotal);
        $this->assertSame('succeeded', $payment->refresh()->expiry_refund_status);
        $this->assertSame(444, $payment->usd_cents);
    }
}
