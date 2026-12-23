<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Jobs\SendReservationPush;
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
