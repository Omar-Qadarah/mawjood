<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleLoginTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.google.client_id' => 'test-client', 'services.google.client_secret' => 'fake-secret']);
        Http::preventStrayRequests();
    }

    public function test_google_redirect_uses_the_current_origin_including_nonstandard_port(): void
    {
        config(['services.google.client_id' => 'browser-test-client']);
        foreach (['http://127.0.0.1:8100', 'https://preview.example.test:9443', 'https://preview.example.test:8443'] as $origin) {
            $response = $this->get($origin.'/auth/google?lang=ar');
            $response->assertRedirect();
            $target = parse_url($response->headers->get('Location'));
            $this->assertSame('https', $target['scheme']);
            $this->assertSame('accounts.google.com', $target['host']);
            parse_str($target['query'], $query);
            $this->assertSame($origin.'/auth/google/callback', $query['redirect_uri']);
            $this->assertSame('browser-test-client', $query['client_id']);
            $this->assertSame('S256', $query['code_challenge_method']);
            $this->assertArrayNotHasKey('client_secret', $query);
        }
    }

    private function callbackUrl(bool $verified = true): string
    {
        Http::fake([
            'https://oauth2.googleapis.com/token' => Http::response(['access_token' => 'test-token']),
            'https://openidconnect.googleapis.com/v1/userinfo' => Http::response([
                'name' => 'Demo', 'sub' => '12345678', 'email' => 'demo@example.test', 'email_verified' => $verified,
            ]),
        ]);
        $response = $this->get('/auth/google?lang=en');
        $response->assertRedirect();
        parse_str(parse_url($response->headers->get('Location'), PHP_URL_QUERY), $query);
        $this->assertSame('S256', $query['code_challenge_method']);
        $this->assertSame(route('google.callback'), $query['redirect_uri']);
        $this->assertArrayNotHasKey('client_secret', $query);

        return '/auth/google/callback?code=demo&state='.$query['state'];
    }

    public function test_new_user_and_replay_protection(): void
    {
        $url = $this->callbackUrl();
        $this->get($url)->assertRedirect('/my-reservations?lang=en');
        $this->assertAuthenticatedAs(User::where('google_id', '12345678')->sole());
        auth()->logout();
        $this->get($url)->assertRedirect();
        $this->assertGuest();
        Http::assertSentCount(2);
    }

    public function test_returning_account(): void
    {
        $user = User::forceCreate(['name' => 'Demo', 'email' => 'demo@example.test', 'google_id' => '12345678']);
        $this->get($this->callbackUrl())->assertRedirect('/my-reservations?lang=en');
        $this->assertAuthenticatedAs($user);
    }

    public function test_invalid_state(): void
    {
        $this->get($this->callbackUrl().'bad')->assertRedirect();
        $this->assertGuest();
        Http::assertNothingSent();
    }

    public function test_unverified_email(): void
    {
        $this->get($this->callbackUrl(false))->assertRedirect();
        $this->assertGuest();
        $this->assertDatabaseMissing('users', ['email' => 'demo@example.test']);
    }

    public function test_password_account_is_not_linked_by_email(): void
    {
        User::forceCreate(['name' => 'Demo', 'email' => 'demo@example.test']);
        $this->get($this->callbackUrl())->assertRedirect();
        $this->assertGuest();
        $this->assertNull(User::whereEmail('demo@example.test')->sole()->google_id);
    }

    public function test_admin_and_suspended_accounts_cannot_enter(): void
    {
        $user = User::forceCreate(['name' => 'Demo', 'email' => 'demo@example.test', 'google_id' => '12345678', 'platform_role' => 'admin']);
        $this->get($this->callbackUrl())->assertRedirect();
        $this->assertGuest();
        $user->forceFill(['platform_role' => 'customer', 'is_active' => false])->save();
        $this->get($this->callbackUrl())->assertRedirect();
        $this->assertGuest();
    }

    public function test_link_requires_local_password_and_then_allows_google(): void
    {
        $user = User::forceCreate(['name' => 'Demo', 'email' => 'demo@example.test', 'password' => 'Demo-password64!']);
        $this->get($this->callbackUrl())->assertRedirect('/login?lang=en&google=link');
        $body = ['email' => $user->email, 'google_link' => session('google_link.token')];
        $this->assertNotEmpty($body['google_link']);
        $this->withHeader('Referer', url('/login'));
        $this->postJson('/api/v1/auth/login', $body + ['password' => 'wrong'])->assertStatus(422);
        $this->assertNull($user->fresh()->google_id);
        $this->postJson('/api/v1/auth/login', $body + ['password' => 'Demo-password64!'])->assertOk();
        $this->assertSame('12345678', $user->fresh()->google_id);
        $this->assertNull(session('google_link'));
        auth()->logout();
        $this->get($this->callbackUrl())->assertRedirect();
        $this->assertAuthenticatedAs($user);
    }

    public function test_expired_link_is_rejected_even_with_valid_password(): void
    {
        $user = User::forceCreate(['name' => 'Demo', 'email' => 'demo@example.test', 'password' => 'Demo-password64!']);
        $this->get($this->callbackUrl());
        $this->withSession(['google_link.expires' => 1])->withHeader('Referer', url('/login'))
            ->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'Demo-password64!',
                'google_link' => session('google_link.token')])->assertStatus(422);
        $this->assertNull($user->fresh()->google_id);
    }

    public function test_android_return_uses_a_fresh_navigation_before_the_browser_switches_modes(): void
    {
        $this->withHeader('User-Agent', 'Mozilla/5.0 (Linux; Android 11) Mobile');
        $url = $this->callbackUrl();
        $this->withHeader('User-Agent', 'Mozilla/5.0 (Linux; Android 11) Mobile')
            ->get($url)->assertOk()->assertViewIs('auth-return')
            ->assertSee('/my-reservations?lang=en')->assertDontSee('code=demo');
        $this->assertAuthenticated();
    }
}
