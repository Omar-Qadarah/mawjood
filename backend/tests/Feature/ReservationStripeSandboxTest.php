<?php

namespace Tests\Feature;

use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReservationSandboxPayment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\View;
use Stripe\ApiRequestor;
use Stripe\HttpClient\ClientInterface;
use Tests\TestCase;

class ReservationStripeSandboxTest extends TestCase
{
    use RefreshDatabase;

    private const WEBHOOK = '/api/v1/stripe/reservation-webhook';

    private ClientInterface $previousClient;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.stripe_reservations' => [
            'enabled' => true,
            'secret' => 'sk_test_fixture',
            'webhook_secret' => 'whsec_fixture',
        ]]);
        $this->previousClient = ApiRequestor::httpClient();
    }

    protected function tearDown(): void
    {
        ApiRequestor::setHttpClient($this->previousClient);
        parent::tearDown();
    }

    public function test_checkout_reuses_open_session_and_replaces_expired_unpaid_session(): void
    {
        [$customer, $reservation] = $this->fixture();
        $http = $this->createMock(ClientInterface::class);
        $calls = 0;
        $firstKey = null;
        $http->expects($this->exactly(4))->method('request')->willReturnCallback(
            function ($method, $url, $headers, $params) use (&$calls, &$firstKey, $reservation) {
                $calls++;
                $payment = ReservationSandboxPayment::sole();
                if ($method === 'post') {
                    $this->assertStringEndsWith('/v1/checkout/sessions', $url);
                    $this->assertSame('usd', $params['line_items'][0]['price_data']['currency']);
                    $this->assertSame(592, $params['line_items'][0]['price_data']['unit_amount']);
                    $this->assertSame(['card'], $params['allowed_payment_method_types']);
                    $this->assertSame($payment->checkout_key, $params['metadata']['mawjood_checkout_key']);
                    $this->assertStringContainsString('/reserve?reservation='.$reservation->id.'&checkout=returned', $params['success_url']);
                    $this->assertNotEmpty(array_filter($headers, fn ($header) => str_contains($header, $payment->checkout_key)));
                    if ($calls === 1) {
                        $firstKey = $payment->checkout_key;
                    } else {
                        $this->assertNotSame($firstKey, $payment->checkout_key);
                    }
                } else {
                    $this->assertSame('get', $method);
                    $this->assertStringEndsWith('/cs_test_initial', $url);
                }

                $id = $calls === 4 ? 'cs_test_replacement' : 'cs_test_initial';
                $session = $this->checkoutSession($payment, $id, [
                    'status' => $calls === 3 ? 'expired' : 'open',
                    'url' => 'https://checkout.stripe.com/c/pay/'.$id,
                    'payment_status' => 'unpaid',
                ]);

                return [json_encode($session, JSON_THROW_ON_ERROR), 200, []];
            },
        );
        ApiRequestor::setHttpClient($http);

        $path = $this->path($reservation);
        $this->actingAs($customer)->postJson($path)->assertOk()
            ->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_initial');
        $this->postJson($path)->assertOk()->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_initial');
        $this->postJson($path)->assertOk()->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_replacement');
        $this->assertDatabaseCount('reservation_sandbox_payments', 1);
        $this->assertDatabaseHas('reservation_sandbox_payments', ['stripe_session_id' => 'cs_test_replacement', 'usd_cents' => 592, 'paid_at' => null]);
        $this->assertSame(ReservationStatus::Confirmed, $reservation->fresh()->status);
    }

    public function test_signed_webhook_requires_saved_test_session_and_amount_and_is_idempotent(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $session = $this->checkoutSession($payment, 'cs_test_saved');

        $this->webhook($session, false)->assertBadRequest();
        $this->webhook(array_replace($session, ['livemode' => true]))->assertNoContent();
        $this->webhook(array_replace($session, ['amount_total' => 590]))->assertNoContent();
        $this->webhook(array_replace($session, ['id' => 'cs_test_unrelated']))->assertNoContent();
        $this->webhook(array_replace($session, ['currency' => 'eur']))->assertNoContent();
        $this->assertNull($payment->fresh()->paid_at);

        $this->webhook($session)->assertNoContent();
        $paidAt = $payment->fresh()->paid_at;
        $this->assertNotNull($paidAt);
        $this->travel(2)->minutes();
        $this->webhook($session)->assertNoContent();
        $this->assertTrue($paidAt->equalTo($payment->fresh()->paid_at));
        $this->assertSame(ReservationStatus::Confirmed, $reservation->fresh()->status);
        $this->actingAs($customer)->getJson('/api/v1/reservations/'.$reservation->id)->assertOk()
            ->assertJsonPath('data.stripe_sandbox.paid', true)
            ->assertJsonPath('data.pricing.service_fee', '0.200')
            ->assertJsonPath('data.pricing.total', '4.200')->assertJsonPath('data.receipt', null);
    }

    public function test_only_synthetic_customer_and_demo_pharmacy_can_use_checkout(): void
    {
        [$customer, $reservation] = $this->fixture();
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->never())->method('request');
        ApiRequestor::setHttpClient($http);

        $this->postJson($this->path($reservation))->assertUnauthorized();
        $this->actingAs(User::factory()->create())->postJson($this->path($reservation))->assertNotFound();

        $this->actingAs($customer);
        config(['services.stripe_reservations.secret' => 'sk_live_placeholder']);
        $this->postJson($this->path($reservation))->assertNotFound();
        $this->postJson(self::WEBHOOK)->assertNotFound();
        $this->getJson('/api/v1/reservations/'.$reservation->id)->assertOk()
            ->assertJsonPath('data.stripe_sandbox', null)->assertJsonPath('data.pricing.total', '4.200');

        config(['services.stripe_reservations.secret' => 'sk_test_fixture']);
        $reservation->pharmacy->update(['license_no' => 'OTHER-PHARMACY']);
        $this->postJson($this->path($reservation))->assertNotFound();
        $this->assertDatabaseCount('reservation_sandbox_payments', 0);
    }

    public function test_checkout_return_retrieves_payment_from_stripe_before_marking_paid(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);

        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->once())->method('request')->willReturnCallback(function ($method, $url) use ($payment) {
            $this->assertSame('get', $method);
            $this->assertStringEndsWith('/cs_test_saved', $url);

            return [json_encode($this->checkoutSession($payment, 'cs_test_saved'), JSON_THROW_ON_ERROR), 200, []];
        });
        ApiRequestor::setHttpClient($http);

        $this->actingAs($customer)->getJson('/api/v1/reservations/'.$reservation->id.'?checkout=returned')
            ->assertOk()->assertJsonPath('data.stripe_sandbox.paid', false);
        $this->postJson($this->path($reservation).'/status', ['paid' => true])->assertOk()->assertJsonPath('data.paid', true);
        $this->assertNotNull($payment->fresh()->paid_at);
    }

    public function test_pickup_pdf_uses_only_a_saved_verified_test_payment(): void
    {
        [$customer, $reservation] = $this->fixture();
        $url = '/api/v1/reservations/'.$reservation->id.'/receipt';

        $this->actingAs($customer)->get($url)->assertNotFound();
        $reservation->update(['status' => ReservationStatus::Completed]);

        config(['services.stripe_reservations.enabled' => false]);
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->never())->method('request');
        ApiRequestor::setHttpClient($http);

        $amounts = [];
        View::composer('customer-pickup-receipt', function ($view) use (&$amounts): void {
            $this->assertSame('4.200', $view->getData()['pricing']['total']);
            $amounts[] = $view->getData()['stripeTestAmountUsd'];
        });

        $this->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $payment = $this->pendingPayment($reservation);
        $this->get($url)->assertOk();
        $payment->update(['paid_at' => now()]);
        $this->get($url.'?download=1')->assertOk()
            ->assertHeader('Content-Disposition', 'attachment; filename=Mawjood-receipt-SANDTEST01.pdf');

        $this->assertSame([null, null, '5.92'], $amounts);
        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]))
            ->get($url)->assertNotFound();
    }

    public function test_history_shows_each_pickups_payment_without_contacting_stripe(): void
    {
        [$customer, $paidPickup] = $this->fixture();
        $paidPickup->update(['status' => ReservationStatus::Completed]);
        $this->pendingPayment($paidPickup)->update(['paid_at' => now()]);
        $unpaidPickup = $paidPickup->replicate()->forceFill([
            'continued_from_reservation_id' => $paidPickup->id, 'code' => 'SANDTEST02',
            'idempotency_key' => 'sandbox-unpaid', 'status' => ReservationStatus::Confirmed,
            'subtotal' => '3.000',
        ]);
        $unpaidPickup->save();
        ReservationSandboxPayment::create([
            'reservation_id' => $unpaidPickup->id, 'checkout_key' => 'd08c797b-9802-4fb3-8b21-49d9bb05bb13',
            'stripe_session_id' => 'cs_test_unpaid', 'usd_cents' => 451, 'expires_at' => now()->addHour(),
        ]);

        config(['services.stripe_reservations.enabled' => false]);
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->never())->method('request');
        ApiRequestor::setHttpClient($http);

        $this->actingAs($customer)->getJson('/api/v1/reservations')
            ->assertOk()
            ->assertJsonPath('data.0.linked_reservations.0.payment', [
                'method' => 'stripe_test', 'stripe_amount_usd' => '5.92',
                'reservation_total' => '4.200', 'reservation_currency' => 'JOD',
            ])
            ->assertJsonPath('data.0.linked_reservations.1.payment', [
                'method' => 'pay_at_pickup', 'stripe_amount_usd' => null,
                'reservation_total' => '3.200', 'reservation_currency' => 'JOD',
            ])
            ->assertJsonPath('data.0.linked_reservations.1.customer_cancellation', 'contact_pharmacy')
            ->assertJsonMissingPath('data.0.linked_reservations.0.payment.stripe_session_id');

        $unpaidPickup->update(['status' => ReservationStatus::Cancelled]);
        $this->getJson('/api/v1/reservations?status=past')->assertOk()
            ->assertJsonPath('data.0.linked_reservations.0.payment.stripe_amount_usd', '5.92')
            ->assertJsonPath('data.0.linked_reservations.1.payment', null);

        $this->actingAs(User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]))
            ->getJson('/api/v1/reservations?status=past')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_history_only_offers_checkout_on_eligible_confirmed_pickups(): void
    {
        [$customer, $reservation] = $this->fixture();
        $history = '/api/v1/reservations';
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->never())->method('request');
        ApiRequestor::setHttpClient($http);

        $this->actingAs($customer)->getJson($history)->assertOk()
            ->assertJsonPath('data.0.stripe_sandbox.can_start', true)
            ->assertJsonPath('data.0.stripe_sandbox.amount_usd', '5.92')
            ->assertJsonPath('data.0.payment.method', 'pay_at_pickup')
            ->assertJsonMissingPath('data.0.stripe_sandbox.stripe_session_id');

        $reservation->forceFill(['pickup_deadline' => now()->addMinutes(31)])->save();
        $this->getJson($history)->assertOk()->assertJsonPath('data.0.stripe_sandbox.can_start', false);
        $reservation->forceFill(['pickup_deadline' => now()->addHours(2)])->save();

        $firstPickup = $reservation->replicate()->forceFill([
            'code' => 'SANDTEST03', 'idempotency_key' => 'sandbox-first',
            'status' => ReservationStatus::Completed,
        ]);
        $firstPickup->save();
        $linkedPickup = $reservation->replicate()->forceFill([
            'code' => 'SANDTEST04', 'idempotency_key' => 'sandbox-linked',
            'continued_from_reservation_id' => $firstPickup->id,
        ]);
        $linkedPickup->save();
        $this->getJson($history)->assertOk()
            ->assertJsonPath('data.0.linked_reservations.0.stripe_sandbox', null)
            ->assertJsonPath('data.0.linked_reservations.1.stripe_sandbox.can_start', true)
            ->assertJsonPath('data.0.linked_reservations.1.payment.method', 'pay_at_pickup');

        $this->pendingPayment($linkedPickup)->update(['paid_at' => now()]);
        $this->getJson($history)->assertOk()
            ->assertJsonPath('data.0.linked_reservations.1.stripe_sandbox.can_start', false)
            ->assertJsonPath('data.0.linked_reservations.1.payment.stripe_amount_usd', '5.92');

        $customer->update(['email' => 'customer@example.com']);
        $this->actingAs($customer->fresh())->getJson($history)->assertOk()
            ->assertJsonPath('data.1.stripe_sandbox', null);
    }

    public function test_open_or_paid_stripe_checkout_blocks_customer_cancellation(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $url = '/api/v1/reservations/'.$reservation->id.'/cancel';

        $this->actingAs($customer)->getJson('/api/v1/reservations')
            ->assertOk()->assertJsonPath('data.0.customer_cancellation', 'contact_pharmacy');
        $this->postJson($url, ['reason' => 'other'])->assertConflict();
        $payment->update(['expires_at' => now()->subMinute(), 'paid_at' => now()]);
        $this->postJson($url, ['reason' => 'other'])->assertConflict();
        $this->assertSame(ReservationStatus::Confirmed, $reservation->fresh()->status);
    }

    public function test_stripe_session_is_checked_before_cancelling_after_its_local_expiry(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $payment->update(['expires_at' => now()->subMinute()]);
        $paid = $this->checkoutSession($payment, 'cs_test_saved');
        $expired = $this->checkoutSession($payment, 'cs_test_saved', ['status' => 'expired', 'payment_status' => 'unpaid']);

        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->exactly(2))->method('request')->willReturn(
            [json_encode($paid, JSON_THROW_ON_ERROR), 200, []],
            [json_encode($expired, JSON_THROW_ON_ERROR), 200, []],
        );
        ApiRequestor::setHttpClient($http);

        $url = '/api/v1/reservations/'.$reservation->id.'/cancel';
        $this->actingAs($customer)->postJson($url, ['reason' => 'other'])->assertConflict();
        $this->assertSame(ReservationStatus::Confirmed, $reservation->fresh()->status);
        $this->postJson($url, ['reason' => 'other'])->assertOk()->assertJsonPath('data.status', 'cancelled');
    }

    private function fixture(): array
    {
        $customer = User::factory()->create(['email' => 'stripe-demo@example.test', 'platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $pharmacy = Pharmacy::create([
            'name_en' => 'Demo Pharmacy', 'name_ar' => 'صيدلية تجريبية',
            'license_no' => 'MAWJOOD-DEMO-STOCK', 'address' => 'Fixture address',
            'city' => 'Amman', 'governorate' => 'Amman', 'latitude' => 31.95, 'longitude' => 35.91,
        ]);

        $reservation = Reservation::create([
            'user_id' => $customer->id, 'pharmacy_id' => $pharmacy->id, 'status' => ReservationStatus::Confirmed,
            'code' => 'SANDTEST01', 'status_changed_at' => now(), 'idempotency_key' => 'sandbox',
            'response_deadline' => now()->addMinutes(30),
            'subtotal' => '4.000', 'service_fee' => '0.200', 'pricing_currency' => 'JOD',
        ]);
        $reservation->forceFill(['pickup_deadline' => now()->addHours(2)])->save();

        return [$customer, $reservation];
    }

    private function path(Reservation $reservation): string
    {
        return '/api/v1/reservations/'.$reservation->id.'/stripe-sandbox';
    }

    private function pendingPayment(Reservation $reservation): ReservationSandboxPayment
    {
        return ReservationSandboxPayment::create([
            'reservation_id' => $reservation->id, 'checkout_key' => '5bfe95d6-aedd-4fae-9b4e-db27201300e1',
            'stripe_session_id' => 'cs_test_saved', 'usd_cents' => 592, 'expires_at' => now()->addHour(),
        ]);
    }

    private function checkoutSession(ReservationSandboxPayment $payment, string $id, array $changes = []): array
    {
        return $changes + [
            'object' => 'checkout.session', 'mode' => 'payment', 'id' => $id, 'status' => 'complete',
            'livemode' => false, 'payment_status' => 'paid', 'currency' => 'usd', 'amount_total' => $payment->usd_cents,
            'metadata' => ['mawjood_checkout_key' => $payment->checkout_key],
        ];
    }

    private function webhook(array $session, bool $validSignature = true)
    {
        $body = json_encode(['type' => 'checkout.session.completed', 'livemode' => false, 'data' => ['object' => $session]], JSON_THROW_ON_ERROR);
        $timestamp = time();
        $signature = hash_hmac('sha256', $timestamp.'.'.$body, $validSignature ? 'whsec_fixture' : 'whsec_incorrect');

        return $this->call('POST', self::WEBHOOK, server: [
            'CONTENT_TYPE' => 'application/json', 'HTTP_STRIPE_SIGNATURE' => "t=$timestamp,v1=$signature",
        ], content: $body);
    }
}
