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
            $this->postJson(self::LOGIN, [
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

    public function test_login_without_a_stateful_session_fails_before_authenticating(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $this->postJson(self::LOGIN, ['email' => $user->email, 'password' => 'password'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertGuest('web');
    }
}
