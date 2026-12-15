<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CustomerProfileTest extends TestCase
{
    use RefreshDatabase;

    private const PROFILE = '/api/v1/customer/profile';

    private const PASSWORD = 'Customer-password1!';

    public function test_customer_can_only_rename_their_own_profile(): void
    {
        $url = self::PROFILE.'/name';
        $this->patchJson($url, ['name' => 'Guest'])->assertUnauthorized();
        $customer = $this->customer();
        $other = $this->customer();
        $this->actingAs($customer, 'web');
        foreach (['   ', str_repeat('a', 151)] as $invalid) {
            $this->patchJson($url, ['name' => $invalid])->assertUnprocessable()->assertJsonValidationErrors('name');
        }
        $this->patchJson($url, ['name' => '  عمر أحمد  ', 'user_id' => $other->id, 'email' => $other->email])
            ->assertOk()->assertJsonPath('data.name', 'عمر أحمد');
        $this->assertSame('عمر أحمد', $customer->fresh()->name);
        $this->assertSame($customer->email, $customer->fresh()->email);
        $this->assertSame($other->name, $other->fresh()->name);
    }

    public function test_customer_avatar_rejects_non_images_and_removed_photos_are_unavailable(): void
    {
        $disk = Storage::fake('local');
        $customer = $this->customer();
        $this->actingAs($customer, 'web');
        $avatar = self::PROFILE.'/avatar';
        $this->getJson($avatar)->assertNotFound();

        $this->post($avatar, ['avatar' => UploadedFile::fake()->create('notes.txt', 1, 'text/plain')], [
            'Accept' => 'application/json',
        ])->assertUnprocessable()->assertJsonValidationErrors('avatar');
        $this->assertNull($customer->fresh()->avatar_path);
        $this->assertSame([], $disk->allFiles());

        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=');
        $this->post($avatar, ['avatar' => UploadedFile::fake()->createWithContent('avatar.png', $bytes)], [
            'Accept' => 'application/json',
        ])->assertOk()->assertJsonMissingPath('data.avatar_path');
        $path = $customer->fresh()->avatar_path;
        $disk->assertExists($path);

        foreach ([$avatar, $avatar.'/original'] as $url) {
            $response = $this->get($url)->assertOk()->assertHeader('Content-Type', 'image/png');
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
            $this->assertSame($bytes, $response->streamedContent());
        }

        $this->deleteJson($avatar)->assertOk()
            ->assertJsonPath('data.avatar_url', null)->assertJsonPath('data.avatar_original_url', null);
        $disk->assertMissing($path);
        $this->getJson($avatar)->assertNotFound();
        $this->getJson($avatar.'/original')->assertNotFound();
    }

    public function test_customer_password_change_checks_the_current_password_and_replaces_it_for_login(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $customer = $this->customer();
        $this->actingAs($customer, 'web')->withHeader('Referer', 'http://localhost/');
        $newPassword = 'Updated-customer1!';
        $change = ['password' => $newPassword, 'password_confirmation' => $newPassword];

        $this->patchJson(self::PROFILE.'/password', $change + ['current_password' => 'incorrect'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->patchJson(self::PROFILE.'/password', $change + ['current_password' => self::PASSWORD])
            ->assertNoContent();

        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $login = ['email' => $customer->email];
        $this->postJson('/api/v1/auth/login', $login + ['password' => self::PASSWORD])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
        $this->postJson('/api/v1/auth/login', $login + ['password' => $newPassword])
            ->assertOk()->assertJsonPath('data.id', $customer->id);
    }

    public function test_customer_account_closure_requires_the_current_password_and_ends_the_session(): void
    {
        config(['sanctum.stateful' => ['localhost']]);
        $customer = $this->customer();
        $this->actingAs($customer, 'web')->withHeader('Referer', 'http://localhost/');

        $this->deleteJson(self::PROFILE, ['current_password' => 'incorrect'])
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.id', $customer->id);
        $this->assertNull($customer->fresh()->anonymized_at);

        $this->deleteJson(self::PROFILE, ['current_password' => self::PASSWORD])->assertNoContent();
        $closed = $customer->fresh();
        $this->assertFalse($closed->is_active);
        $this->assertNull($closed->email);
        $this->assertNotNull($closed->anonymized_at);
        $this->assertGuest('web');
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    private function customer(): User
    {
        return User::factory()->create([
            'platform_role' => PlatformRole::Customer,
            'is_active' => true,
            'password' => self::PASSWORD,
        ]);
    }
}
