<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CustomerAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    private const REGISTER = '/api/v1/auth/register';

    public function test_signup_requires_matching_passwords_and_rejects_a_case_variant_of_an_existing_email(): void
    {
        $payload = [
            'name' => 'Test Customer',
            'email' => 'Customer@example.test',
            'password' => 'Customer-password1!',
            'password_confirmation' => 'Customer-password1!',
        ];

        $this->postJson(self::REGISTER, array_replace($payload, ['password_confirmation' => 'Other-password1!']))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertDatabaseEmpty('users');

        $this->postJson(self::REGISTER, $payload)->assertCreated()
            ->assertJsonPath('data.email', 'customer@example.test')
            ->assertJsonPath('data.portal', 'customer');
        $this->postJson(self::REGISTER, array_replace($payload, ['email' => 'CUSTOMER@example.test']))
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertDatabaseCount('users', 1);
    }

    #[DataProvider('logoutEndpoints')]
    public function test_logging_out_invalidates_the_session(string $endpoint, ?string $redirect): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $customer = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->actingAs($customer, 'web')->withHeader('Referer', 'http://localhost/')
            ->withSession(['flow_marker' => 'before logout']);

        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.id', $customer->id);

        $response = $this->post($endpoint);
        if ($redirect === null) {
            $response->assertNoContent();
        } else {
            $response->assertRedirect($redirect)->assertStatus(303);
        }

        $response->assertSessionMissing('flow_marker');
        $this->assertGuest('web');
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public static function logoutEndpoints(): array
    {
        return [
            'API logout' => ['/api/v1/auth/logout', null],
            'web logout preserves language' => ['/logout?lang=en', '/?lang=en'],
        ];
    }
}
