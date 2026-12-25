<?php

namespace Tests\Feature;

use App\Enums\MembershipRole;
use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PortalAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_can_search_and_protected_pages_use_the_correct_login(): void
    {
        $this->get('/reserve?search=demo')->assertOk();
        $this->get('/admin')->assertRedirect(route('admin.login'));
        $this->get('/admin?lang=ar&section=medicines')->assertRedirect(route('admin.login', ['lang' => 'ar']));
        $this->get('/admin/login')->assertOk()->assertSee('data-login-page="true"', false);
        foreach (['/owner', '/my-profile', '/my-reservations', '/read-prescription', '/reserve?reservation=1'] as $path) {
            $this->get($path)->assertRedirect(route('login'));
        }

        $selection = '/reserve?pharmacy=7&listing=11';
        $this->get($selection)->assertRedirect(route('login'));
        $this->get('/login')->assertOk()->assertSee('data-login-page="true"', false);

        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        config(['sanctum.stateful' => ['localhost']]);
        $this->withSession(['url.intended' => url($selection)])
            ->withHeader('Referer', 'http://localhost/login')->postJson('/api/v1/auth/login', [
            'email' => $customer->email,
            'password' => 'password',
        ])->assertOk()->assertJsonPath('data.portal', 'customer')->assertJsonPath('redirect_url', $selection);
    }

    public function test_each_portal_rejects_other_roles_on_pages_and_apis(): void
    {
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $pharmacy = Pharmacy::create([
            'name_en' => 'Portal Pharmacy', 'name_ar' => 'صيدلية تجريبية', 'license_no' => 'PORTAL-PHARMACY',
            'address' => 'Demo address', 'city' => 'Amman', 'governorate' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);
        $membership = Membership::forceCreate([
            'user_id' => $owner->id, 'pharmacy_id' => $pharmacy->id, 'role' => MembershipRole::Owner, 'is_active' => true,
        ]);

        foreach ([
            [$admin, '/admin', '/api/v1/admin/dashboard/summary'],
            [$owner, '/owner', '/api/v1/pharmacy-operations/pharmacies'],
            [$customer, '/my-reservations', '/api/v1/reservations'],
        ] as [$user, $allowedPage, $allowedApi]) {
            $this->app['auth']->forgetGuards();
            $this->actingAs($user, 'web')->get($allowedPage)->assertOk();
            $this->getJson($allowedApi)->assertOk();
            if ($user === $customer) {
                $this->get('/')->assertOk();
            } else {
                foreach (['/', '/search', '/medicine-directory', '/pharmacy-directory', '/favorites', '/reserve', '/my-profile', '/read-prescription'] as $path) {
                    $this->get($path.'?lang=en')->assertRedirect($allowedPage.'?lang=en');
                }
                $this->get('/?lang=ar', ['X-Mawjood-Page' => '1'])->assertRedirect($allowedPage.'?lang=ar');
            }
            $this->get('/login')->assertRedirect($allowedPage);
            $this->get('/admin/login')->assertRedirect($allowedPage);
            $this->get('/login?lang=ar')->assertRedirect($allowedPage.'?lang=ar');
            $this->get('/admin/login?lang=en')->assertRedirect($allowedPage.'?lang=en');
            foreach (array_diff(['/admin', '/owner', '/my-reservations'], [$allowedPage]) as $page) {
                if ($page === '/my-reservations') {
                    $this->get($page)->assertRedirect($allowedPage);
                } else {
                    $this->get($page)->assertForbidden();
                }
            }
            foreach (array_diff(['/api/v1/admin/dashboard/summary', '/api/v1/pharmacy-operations/pharmacies', '/api/v1/reservations'], [$allowedApi]) as $api) {
                $this->getJson($api)->assertForbidden();
            }
        }

        $membership->forceFill(['is_active' => false])->save();
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web')->get('/owner')->assertForbidden();
        $this->get('/my-profile')->assertOk();
    }
}
