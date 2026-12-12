<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use App\Notifications\CustomerPasswordReset;
use App\Support\PortalAccess;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Tests\TestCase;

class CustomerPasswordRecoveryTest extends TestCase
{
    use RefreshDatabase;

    private const REQUEST_LINK = '/api/v1/auth/forgot-password';
    private const RESET = '/api/v1/auth/reset-password';
    private const PASSWORD = 'New-password1!';

    public function test_customers_and_pharmacy_owners_use_the_same_recovery_flow(): void
    {
        Notification::fake();
        config(['session.driver' => 'database']);
        $customer = User::factory()->create(['locale' => 'en', 'is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $owner = User::factory()->create(['locale' => 'ar', 'is_active' => true, 'platform_role' => PlatformRole::Customer]);
        $pharmacy = Pharmacy::create([
            'name_ar' => 'صيدلية الاختبار',
            'name_en' => 'Recovery Test Pharmacy',
            'license_no' => 'RECOVERY-TEST',
            'city' => 'Amman',
            'governorate' => 'Amman',
            'address' => 'Test address',
            'latitude' => 31.9539,
            'longitude' => 35.9106,
        ]);
        $membership = new Membership(['user_id' => $owner->id, 'pharmacy_id' => $pharmacy->id]);
        $membership->role = MembershipRole::Owner;
        $membership->is_active = true;
        $membership->save();
        $this->assertSame('owner', PortalAccess::role($owner));

        foreach ([$customer, $owner] as $user) {
            DB::table('sessions')->insert([
                'id' => 'reset-user-'.$user->id,
                'user_id' => $user->id,
                'payload' => '',
                'last_activity' => now()->timestamp,
            ]);
            $link = $this->requestLink($user);
            $payload = $this->resetPayload($link);
            $this->postJson(self::RESET, [...$payload, 'password_confirmation' => 'Wrong-confirmation1!'])
                ->assertUnprocessable()->assertJsonValidationErrors('password');
            $this->postJson(self::RESET, $payload)->assertNoContent();
            $this->postJson(self::RESET, $payload)->assertUnprocessable()->assertJsonValidationErrors('token');
            $this->assertTrue(Hash::check(self::PASSWORD, $user->fresh()->password));
            $this->assertNull($user->fresh()->remember_token);
            $this->assertDatabaseMissing('sessions', ['id' => 'reset-user-'.$user->id]);
        }

        $this->assertDatabaseEmpty('password_reset_tokens');
    }

    public function test_requests_for_unknown_or_ineligible_accounts_give_the_same_empty_response(): void
    {
        Notification::fake();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin]);
        $inactive = User::factory()->create(['is_active' => false]);
        $anonymized = User::factory()->create(['anonymized_at' => now()]);

        foreach ([$admin->email, $inactive->email, $anonymized->email, 'missing@example.test'] as $email) {
            $this->postJson(self::REQUEST_LINK, ['email' => $email])->assertNoContent();
        }

        Notification::assertNothingSent();
        $this->assertDatabaseEmpty('password_reset_tokens');
    }

    public function test_tokens_are_bound_to_the_account_flow_and_expiration(): void
    {
        Notification::fake();
        $first = User::factory()->create(['locale' => 'en']);
        $other = User::factory()->create(['locale' => 'en']);
        $link = $this->requestLink($first);
        $payload = $this->resetPayload($link);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin]);

        $this->postJson(self::RESET, [...$payload, 'email' => $other->email])
            ->assertUnprocessable()->assertJsonValidationErrors('token');
        $this->postJson(self::RESET, [...$payload, 'email' => $admin->email, 'token' => Password::createToken($admin)])
            ->assertUnprocessable()->assertJsonValidationErrors('token');

        $first->forceFill(['platform_role' => PlatformRole::Admin])->save();
        $this->postJson('/api/v1/auth/admin/reset-password', $payload)
            ->assertUnprocessable()->assertJsonValidationErrors('token');
        $first->forceFill(['platform_role' => PlatformRole::Customer])->save();

        $this->travel(11)->minutes();
        $this->postJson(self::RESET, $payload)->assertUnprocessable()->assertJsonValidationErrors('token');
        $this->assertFalse(Hash::check(self::PASSWORD, $first->fresh()->password));
    }

    private function requestLink(User $user): array
    {
        $this->postJson(self::REQUEST_LINK, ['email' => strtoupper($user->email)])->assertNoContent();
        $notification = Notification::sent($user, CustomerPasswordReset::class)->sole();
        $mail = $notification->toMail($user);
        $this->assertSame('/reset-password', parse_url($mail->actionUrl, PHP_URL_PATH));
        parse_str(parse_url($mail->actionUrl, PHP_URL_QUERY), $query);
        $this->assertSame(['flow' => 'customer', 'lang' => $user->locale], $query);
        if ($user->locale === 'ar') {
            $this->assertSame('استعادة كلمة المرور في موجود', $mail->subject);
        }
        parse_str(parse_url($mail->actionUrl, PHP_URL_FRAGMENT), $fragment);
        $this->assertSame($user->email, $fragment['email']);

        return $fragment;
    }

    private function resetPayload(array $fragment): array
    {
        return $fragment + ['password' => self::PASSWORD, 'password_confirmation' => self::PASSWORD];
    }
}
