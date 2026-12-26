<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PortalAuthenticationApiTest extends TestCase
{
    use RefreshDatabase;

    private const LOGIN = '/api/v1/auth/login';
    private const ADMIN_LOGIN = '/api/v1/auth/admin/login';
    private const ME = '/api/v1/auth/me';

    public function test_login_issues_a_session_for_each_portal_and_other_portals_are_forbidden(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Origin', 'http://localhost');
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $pharmacy = Pharmacy::create([
            'name_en' => 'Auth Pharmacy', 'name_ar' => 'صيدلية الاختبار', 'license_no' => 'API-AUTH-TEST',
            'address' => 'Test address', 'city' => 'Amman', 'governorate' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $membership = Membership::forceCreate([
            'user_id' => $owner->id, 'pharmacy_id' => $pharmacy->id, 'role' => MembershipRole::Owner, 'is_active' => true,
        ]);

        $portals = [
            'admin' => [$admin, '/admin', '/api/v1/admin/dashboard/summary'],
            'owner' => [$owner, '/owner', '/api/v1/pharmacy-operations/pharmacies'],
            'customer' => [$customer, '/my-reservations', '/api/v1/reservations'],
        ];
        $this->getJson(self::ME)->assertUnauthorized();
        foreach ($portals as $role => [$user, $destination, $endpoint]) {
            $this->app['auth']->forgetGuards();
            $this->postJson($role === 'admin' ? self::LOGIN : self::ADMIN_LOGIN, [
                'email' => $user->email,
                'password' => 'password',
                'remember' => true,
            ])->assertUnprocessable()->assertJsonValidationErrors('email');
            $this->assertGuest('web');
            $this->assertSame($user->platform_role, $user->fresh()->platform_role);
            $this->postJson($role === 'admin' ? self::ADMIN_LOGIN : self::LOGIN, [
                'email' => strtoupper($user->email),
                'password' => 'password',
                'remember' => true,
            ])->assertOk()->assertJsonPath('data.portal', $role)->assertJsonPath('redirect_url', $destination);
            $this->getJson(self::ME)->assertOk()->assertJsonPath('data.id', $user->id);

            foreach ($portals as $otherRole => [, , $otherEndpoint]) {
                $this->getJson($otherEndpoint)->assertStatus($role === $otherRole ? 200 : 403);
            }
            if ($role === 'owner') {
                $membership->forceFill(['is_active' => false])->save();
                $this->getJson($endpoint)->assertForbidden();
            }
            $this->postJson('/api/v1/auth/logout')->assertNoContent();
            $this->app['auth']->forgetGuards();
            $this->getJson(self::ME)->assertUnauthorized();
        }
    }

    public function test_admin_login_preserves_the_requested_section_and_rejects_inactive_admins(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Origin', 'http://localhost');
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => false]);
        $credentials = ['email' => $admin->email, 'password' => 'password'];
        $this->postJson(self::ADMIN_LOGIN, $credentials)->assertUnprocessable();
        $this->assertGuest('web');
        $admin->forceFill(['is_active' => true])->save();
        $path = '/admin?lang=en&section=medicines';
        $this->get($path)->assertRedirect(route('admin.login', ['lang' => 'en']));
        $this->postJson(self::ADMIN_LOGIN, $credentials)->assertOk()->assertJsonPath('redirect_url', $path);
    }

    public function test_login_rejects_invalid_inputs_credentials_and_inactive_accounts(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Origin', 'http://localhost');
        $active = User::factory()->create(['is_active' => true]);
        $inactive = User::factory()->create(['is_active' => false]);

        foreach ([['unexpected'], $inactive->email, $active->email] as $email) {
            $this->postJson(self::LOGIN, ['email' => $email, 'password' => $email === $active->email ? 'wrong-password' : 'password'])
                ->assertUnprocessable()->assertJsonValidationErrors('email');
            $this->assertGuest('web');
        }
    }

    public function test_deactivation_ends_an_existing_browser_session_even_after_reactivation(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $this->withHeader('Origin', 'http://localhost');
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->postJson(self::LOGIN, ['email' => $customer->email, 'password' => 'password'])->assertOk();
        $this->getJson(self::ME)->assertOk();

        $customer->forceFill(['is_active' => false])->save();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/live-updates')->assertUnauthorized();
        $this->assertGuest('web');

        $customer->forceFill(['is_active' => true])->save();
        $this->app['auth']->forgetGuards();
        $this->getJson(self::ME)->assertUnauthorized();
    }

    public function test_login_without_a_stateful_session_fails_before_authenticating(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $this->postJson(self::LOGIN, ['email' => $user->email, 'password' => 'password'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest('web');
    }
}
