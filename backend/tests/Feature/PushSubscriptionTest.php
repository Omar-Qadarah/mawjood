<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Jobs\SendReservationPush;
use App\Jobs\SendPharmacyReviewPush;
use App\Models\ReviewRequest;
use App\Models\Pharmacy;
use App\Models\PushSubscription;
use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\User;
use GuzzleHttp\Client;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Minishlink\WebPush\VAPID;
use Tests\TestCase;

class PushSubscriptionTest extends TestCase
{
    use RefreshDatabase;

    private const PATH = '/api/v1/push-subscriptions';

    private function device(): array
    {
        return [
            'endpoint' => 'https://fcm.googleapis.com/fcm/send/fictional-device',
            'keys' => ['p256dh' => 'B'.str_repeat('a', 86), 'auth' => str_repeat('b', 22)],
            'language' => 'ar',
        ];
    }

    public function test_subscription_requires_an_authenticated_session_and_an_approved_provider(): void
    {
        $this->withHeader('Origin', config('app.url'));
        $this->putJson(self::PATH, $this->device())->assertUnauthorized();
        $this->actingAs(User::factory()->create(['is_active' => true]), 'web');
        foreach (['http://127.0.0.1', 'https://fcm.googleapis.com.invalid/fcm/send/x', 'https://push.apple.com@localhost/x'] as $url) {
            $this->putJson(self::PATH, ['endpoint' => $url] + $this->device())->assertUnprocessable();
        }
        $this->assertDatabaseCount('push_subscriptions', 0);
    }

    public function test_device_is_encrypted_idempotent_and_scoped_to_its_account(): void
    {
        $key = tempnam(sys_get_temp_dir(), 'push');
        file_put_contents($key, json_encode(['publicKey' => 'test', 'privateKey' => 'test']));
        config(['push.key_path' => $key]);
        try {
            $this->withHeader('Origin', config('app.url'));
            $owner = User::factory()->create(['is_active' => true]);
            $this->actingAs($owner, 'web');
            $this->putJson(self::PATH, $this->device())->assertNoContent();
            $this->putJson(self::PATH, $this->device())->assertNoContent();
            $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
            $this->assertDatabaseCount('push_subscriptions', 1);
            $this->assertStringNotContainsString('fictional-device', DB::table('push_subscriptions')->value('subscription'));
            $this->assertSame($owner->id, PushSubscription::sole()->user_id);
            $this->app['auth']->forgetGuards();
            $this->actingAs(User::factory()->create(['is_active' => true]), 'web');
            $this->postJson(self::PATH, $this->device())->assertJsonPath('active', false);
            $this->deleteJson(self::PATH, $this->device())->assertNoContent();
            $this->assertDatabaseCount('push_subscriptions', 1);
            $this->app['auth']->forgetGuards();
            $this->actingAs($owner, 'web')->deleteJson(self::PATH, $this->device())->assertNoContent();
            $this->assertDatabaseCount('push_subscriptions', 0);
        } finally {
            unlink($key);
        }
    }

    public function test_reassigning_a_device_starts_a_new_notification_window(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'push');
        file_put_contents($file, json_encode(['publicKey' => 'test', 'privateKey' => 'test']));
        config(['push.key_path' => $file]);
        try {
            $this->withHeader('Origin', config('app.url'));
            $first = User::factory()->create(['is_active' => true]);
            $second = User::factory()->create(['is_active' => true]);
            $this->actingAs($first, 'web')->putJson(self::PATH, $this->device())->assertNoContent();
            $previous = PushSubscription::sole()->created_at;
            $this->travel(1)->minute();
            $this->app['auth']->forgetGuards();
            $this->actingAs($second, 'web')->putJson(self::PATH, $this->device())->assertNoContent();
            $device = PushSubscription::sole();
            $this->assertSame($second->id, $device->user_id);
            $this->assertTrue($device->created_at->gt($previous));
            $this->app['auth']->forgetGuards();
            $this->actingAs($first, 'web')->deleteJson(self::PATH, $this->device())->assertNoContent();
            $this->assertSame($second->id, PushSubscription::sole()->user_id);
        } finally {
            unlink($file);
        }
    }

    public function test_password_change_keeps_only_this_device_until_logout(): void
    {
        $file = tempnam(sys_get_temp_dir(), 'push');
        file_put_contents($file, json_encode(['publicKey' => 'test', 'privateKey' => 'test']));
        config(['push.key_path' => $file]);
        try {
            $this->withHeader('Origin', config('app.url'));
            $customer = User::factory()->create(['platform_role' => 'customer', 'is_active' => true, 'password' => 'Local-old1!']);
            $this->actingAs($customer, 'web')->putJson(self::PATH, $this->device())->assertNoContent();
            $other = PushSubscription::sole()->replicate();
            $other->session_hash = hash('sha256', 'second');
            $other->endpoint_hash = hash('sha256', 'other');
            $other->save();
            $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
            $this->patchJson('/api/v1/customer/profile/password', [
                'current_password' => 'Local-old1!', 'password' => 'Local-new2!', 'password_confirmation' => 'Local-new2!',
            ])->assertNoContent();
            $this->withCredentials()->withCookie(config('session.cookie'), session()->getId());
            $this->postJson(self::PATH, ['language' => 'en'] + $this->device())->assertJsonPath('active', true);
            $this->assertSame('en', PushSubscription::sole()->language);
            $this->postJson('/api/v1/auth/logout')->assertSuccessful();
            $this->assertDatabaseCount('push_subscriptions', 0);
        } finally {
            unlink($file);
        }
    }

    public function test_only_active_admin_devices_receive_new_pending_pharmacy_reviews(): void
    {
        Queue::fake();
        $file = tempnam(sys_get_temp_dir(), 'push');
        file_put_contents($file, json_encode(VAPID::createVapidKeys()));
        config(['push.key_path' => $file, 'push.subject' => 'https://example.test']);
        try {
            $owner = User::factory()->create(['is_active' => true, 'platform_role' => 'customer']);
            $admin = User::factory()->create(['is_active' => true, 'platform_role' => 'admin']);
            $inactive = User::factory()->create(['is_active' => false, 'platform_role' => 'admin']);
            foreach ([$owner, $admin, $inactive] as $user) {
                $device = $this->device();
                $device['endpoint'] .= $user->id;
                $device['keys']['p256dh'] = VAPID::createVapidKeys()['publicKey'];
                PushSubscription::create([
                    'endpoint_hash' => hash('sha256', $device['endpoint']), 'user_id' => $user->id,
                    'session_hash' => hash('sha256', 'test'), 'subscription' => $device, 'language' => 'ar',
                ]);
            }
            $id = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/pharmacies', [
                'name_ar' => 'صيدلية موجود', 'name_en' => 'Mawjood Pharmacy', 'license_no' => 'TEST-PUSH',
                'address' => 'Existing address', 'city' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.93,
            ])->assertCreated()->json('review_request.id');
            Queue::assertPushed(SendPharmacyReviewPush::class, fn ($job) => $job->reviewId === $id && $job->queue === 'push');
            $history = [];
            $stack = HandlerStack::create(new MockHandler([new Response(201), new Response(201), new Response(201)]));
            $stack->push(Middleware::history($history));
            $client = new Client(['handler' => $stack]);
            $job = new SendPharmacyReviewPush($id);
            $job->send($client);
            $this->assertCount(1, $history);
            $this->assertSame($this->device()['endpoint'].$admin->id, (string) $history[0]['request']->getUri());
            $this->assertSame('aes128gcm', $history[0]['request']->getHeaderLine('Content-Encoding'));
            $review = ReviewRequest::findOrFail($id);
            $review->forceFill(['type' => ReviewRequest::INSURANCE])->save();
            $job->send($client);
            $review->forceFill(['type' => ReviewRequest::UPDATE, 'status' => ReviewRequest::REJECTED])->save();
            $job->send($client);
            $this->assertCount(1, $history);
        } finally {
            unlink($file);
        }
    }

    public function test_customer_and_owner_receive_encrypted_alerts_and_expired_devices_are_removed(): void
    {
        Queue::fake();
        $keys = VAPID::createVapidKeys();
        $file = tempnam(sys_get_temp_dir(), 'push');
        file_put_contents($file, json_encode($keys));
        config(['push.key_path' => $file, 'push.subject' => 'https://example.test']);
        try {
            $customer = User::factory()->create(['is_active' => true, 'platform_role' => 'customer']);
            $owner = User::factory()->create(['is_active' => true, 'platform_role' => 'customer']);
            $pharmacy = Pharmacy::forceCreate([
                'name_en' => 'Test', 'name_ar' => 'اختبار', 'license_no' => 'PUSH-TEST', 'address' => 'Test',
                'city' => 'Amman', 'governorate' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91, 'status' => 'active',
            ]);
            $owner->pharmacies()->attach($pharmacy->id, ['role' => 'owner', 'is_active' => true]);
            foreach ([$customer, $owner] as $user) {
                $device = $this->device();
                $device['endpoint'] .= $user->id;
                $device['keys']['p256dh'] = VAPID::createVapidKeys()['publicKey'];
                PushSubscription::create([
                    'endpoint_hash' => hash('sha256', $device['endpoint']), 'user_id' => $user->id,
                    'session_hash' => hash('sha256', 'test'), 'subscription' => $device, 'language' => 'ar',
                ]);
            }
            $booking = Reservation::create([
                'user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id, 'status' => ReservationStatus::Pending,
                'code' => 'PUSHDEMO01', 'status_changed_at' => now(), 'idempotency_key' => 'push-demo',
                'response_deadline' => now()->addMinutes(30), 'subtotal' => '4.000', 'service_fee' => '0.200', 'pricing_currency' => 'JOD',
            ]);
            Queue::assertPushed(SendReservationPush::class, 1);
            $notice = ReservationNotification::where('reservation_id', $booking->id)->sole();
            app()->call([new SendReservationPush(0), 'handle']);
            $history = [];
            $stack = HandlerStack::create(new MockHandler([new Response(201), new Response(410)]));
            $stack->push(Middleware::history($history));
            (new SendReservationPush($notice->id))->send(new Client(['handler' => $stack]));
            $this->assertCount(2, $history);
            foreach ($history as $delivery) {
                $this->assertSame('aes128gcm', $delivery['request']->getHeaderLine('Content-Encoding'));
                $this->assertStringStartsWith('vapid ', $delivery['request']->getHeaderLine('Authorization'));
                $this->assertStringNotContainsString('language', (string) $delivery['request']->getBody());
            }
            $this->assertSame($customer->id, PushSubscription::sole()->user_id);
        } finally {
            unlink($file);
        }
    }
}
