<?php

namespace Tests\Feature;

use App\Actions\Reservation\CreateReservationAction;
use App\Actions\Reservation\ReviewReservationAction;
use App\Models\InventoryItem;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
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

    public function test_confirmed_booking_can_be_paid_by_signed_webhook_and_collected_once(): void
    {
        config(['app.url' => 'https://demo.example.ts.net:8443']);
        User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->seed([DemoMedicineSeeder::class, DemoInventorySeeder::class]);
        $item = InventoryItem::whereHas('medicine', fn ($query) => $query->where('name_en', 'Demo Paracetamol Tablets'))->firstOrFail();
        $customer = User::factory()->create(['email' => 'booking@example.com', 'platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($item->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $pending = app(CreateReservationAction::class)->execute($customer, [
            'pharmacy_id' => $item->pharmacy_id, 'idempotency_key' => 'demo-checkout',
            'items' => [['inventory_item_id' => $item->id, 'quantity' => 2]],
        ]);
        $booking = app(ReviewReservationAction::class)->execute($pending, $owner, ReservationStatus::Confirmed, null);
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->once())->method('request')->willReturnCallback(function ($method, $url, $headers, $params) use ($booking) {
            $this->assertSame('https://demo.example.ts.net:8443/reserve?reservation='.$booking->id.'&checkout=returned', $params['success_url']);
            $payment = ReservationSandboxPayment::where('reservation_id', $booking->id)->sole();
            $session = $this->checkoutSession($payment, 'cs_test_demo', [
                'status' => 'open', 'payment_status' => 'unpaid', 'url' => 'https://checkout.stripe.com/c/pay/cs_test_demo',
            ]);

            return [json_encode($session, JSON_THROW_ON_ERROR), 200, []];
        });
        ApiRequestor::setHttpClient($http);
        $this->actingAs($customer)->postJson($this->path($booking))->assertOk();
        $payment = ReservationSandboxPayment::where('reservation_id', $booking->id)->sole();
        $code = '/api/v1/reservations/'.$booking->id.'/pickup-code';
        $this->postJson($code)->assertConflict();
        $this->webhook($this->checkoutSession($payment, 'cs_test_demo'))->assertNoContent();
        $this->assertNotNull($payment->fresh()->paid_at);
        $pickup = $this->postJson($code)->assertCreated()->json('data.pickup_code');
        $this->app['auth']->forgetGuards();
        $complete = '/api/v1/pharmacy-operations/reservations/'.$booking->id.'/complete';
        $this->actingAs($owner, 'web')->postJson($complete, ['pickup_code' => $pickup])->assertOk()->assertJsonPath('data.status', 'completed');
        $this->postJson($complete, ['pickup_code' => $pickup])->assertConflict();
    }

    public function test_suspended_pharmacy_blocks_new_checkout_before_contacting_stripe(): void
    {
        [$customer, $reservation] = $this->fixture();
        $reservation->pharmacy->forceFill(['status' => 'suspended'])->save();
        $this->actingAs($customer)->postJson($this->path($reservation))->assertConflict();
        $this->assertDatabaseCount('reservation_sandbox_payments', 0);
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
        $code = '/api/v1/reservations/'.$reservation->id.'/pickup-code';
        $this->actingAs($customer)->postJson($code)->assertConflict();
        $this->actingAs($customer)->postJson($path)->assertOk()
            ->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_initial');
        $this->postJson($code)->assertConflict();
        $this->postJson($code, ['payment_method' => 'cash'])->assertConflict();
        $this->postJson($path)->assertOk()->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_initial');
        $this->postJson($path)->assertOk()->assertJsonPath('data.url', 'https://checkout.stripe.com/c/pay/cs_test_replacement');
        $this->assertDatabaseCount('reservation_sandbox_payments', 1);
        $this->assertDatabaseHas('reservation_sandbox_payments', ['stripe_session_id' => 'cs_test_replacement', 'usd_cents' => 592, 'paid_at' => null]);
        $this->assertSame(ReservationStatus::Confirmed, $reservation->fresh()->status);
        $this->assertNull($reservation->fresh()->pickup_code_secret);
        $payment = ReservationSandboxPayment::sole();
        $this->webhook($this->checkoutSession($payment, 'cs_test_replacement'))->assertNoContent();
        $issued = $this->postJson($code)->assertCreated()->json('data.pickup_code');
        $this->assertMatchesRegularExpression('/^\d{6}$/', $issued);
        $this->postJson($code)->assertCreated()->assertJsonPath('data.pickup_code', $issued);
    }

    public function test_cash_selection_issues_code_and_closes_card_checkout(): void
    {
        [$customer, $reservation] = $this->fixture();
        $this->actingAs($customer)->postJson('/api/v1/reservations/'.$reservation->id.'/pickup-code', [
            'payment_method' => 'cash',
        ])->assertCreated();
        $this->assertSame('cash', $reservation->fresh()->pickup_payment_method);
        $this->postJson($this->path($reservation))->assertConflict();
    }

    public function test_return_after_decline_keeps_pickup_code_locked_until_a_successful_retry(): void
    {
        [$customer, $reservation] = $this->fixture();
        $reservation->forceFill(['pickup_payment_method' => 'card'])->save();
        $payment = $this->pendingPayment($reservation);
        $intent = [
            'object' => 'payment_intent', 'id' => 'pi_checkout_retry', 'livemode' => false,
            'currency' => 'usd', 'amount' => $payment->usd_cents,
            'metadata' => ['mawjood_checkout_key' => $payment->checkout_key],
        ];
        $declined = $this->checkoutSession($payment, 'cs_test_saved', [
            'status' => 'open', 'payment_status' => 'unpaid',
            'payment_intent' => $intent + ['last_payment_error' => ['code' => 'card_declined']],
        ]);
        $paid = $this->checkoutSession($payment, 'cs_test_saved', ['payment_intent' => $intent]);
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->exactly(2))->method('request')->willReturn(
            [json_encode($declined, JSON_THROW_ON_ERROR), 200, []],
            [json_encode($paid, JSON_THROW_ON_ERROR), 200, []],
        );
        ApiRequestor::setHttpClient($http);

        $status = $this->path($reservation).'/status';
        $code = '/api/v1/reservations/'.$reservation->id.'/pickup-code';
        $this->actingAs($customer)->postJson($status)->assertOk()
            ->assertJsonPath('data.paid', false)
            ->assertJsonPath('data.can_start', true)
            ->assertJsonPath('data.last_attempt_failed', true);
        $this->postJson($code)->assertConflict();
        $this->postJson($status)->assertOk()
            ->assertJsonPath('data.paid', true)->assertJsonPath('data.last_attempt_failed', false);
        $this->assertSame('pi_checkout_retry', $payment->fresh()->stripe_payment_intent_id);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $this->postJson($code)->assertCreated()->json('data.pickup_code'));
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

    public function test_checkout_requires_the_reservation_customer_and_test_keys(): void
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
        $customer->forceFill(['is_active' => false])->save();
        $this->postJson($this->path($reservation))->assertNotFound();
        $this->assertDatabaseCount('reservation_sandbox_payments', 0);
    }

    public function test_payment_and_refund_notices_require_verified_matching_events_and_are_account_scoped(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $intent = [
            'object' => 'payment_intent', 'id' => 'pi_test_notice', 'livemode' => false,
            'currency' => 'usd', 'amount' => 592, 'metadata' => ['mawjood_checkout_key' => $payment->checkout_key],
        ];
        $this->webhook($intent, false, 'payment_intent.payment_failed')->assertBadRequest();
        $this->webhook(array_replace($intent, ['amount' => 591]), type: 'payment_intent.payment_failed')->assertNoContent();
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'payment_failed']);
        $this->webhook($intent, type: 'payment_intent.payment_failed')->assertNoContent();
        $this->webhook($intent, type: 'payment_intent.payment_failed')->assertNoContent();
        $this->assertNull($payment->fresh()->paid_at);
        $this->webhook($this->checkoutSession($payment, 'cs_test_saved', ['payment_intent' => $intent['id']]))->assertNoContent();

        $refund = ['object' => 'refund', 'id' => 're_test_notice', 'payment_intent' => $intent['id'],
            'currency' => 'usd', 'amount' => 592, 'status' => 'succeeded'];
        $this->webhook(array_replace($refund, ['status' => 'pending']), type: 'refund.created')->assertNoContent();
        $this->webhook(array_replace($refund, ['amount' => 100]), type: 'refund.updated')->assertNoContent();
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);
        $this->webhook($refund, type: 'refund.updated')->assertNoContent();
        $this->webhook($refund, type: 'refund.updated')->assertNoContent();

        $endpoint = '/api/v1/customer/notifications';
        $response = $this->actingAs($customer)->getJson($endpoint)->assertOk()->assertJsonCount(5, 'data');
        $notices = collect($response->json('data'))->keyBy('event');
        foreach (['payment_failed', 'paid', 'refunded'] as $event) {
            $this->assertSame($reservation->id, $notices[$event]['reservation_id']);
        }
        $this->assertSame(592, $notices['refunded']['amount_usd_cents']);
        $this->getJson($endpoint.'?category=payments')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('unread_count', $response->json('unread_count'));
        $this->getJson($endpoint.'?category=refunds')->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.event', 'refunded');
        $this->getJson($endpoint.'?category=invalid')->assertUnprocessable();
        $this->getJson('/api/v1/reservations/'.$reservation->id)->assertOk();
        $other = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $this->actingAs($other)->getJson($endpoint)->assertJsonCount(0, 'data');
        $this->patchJson($endpoint.'/'.$notices['refunded']['id'], ['action' => 'read'])->assertNotFound();
    }

    public function test_pickup_reminder_is_created_once_when_thirty_minutes_remain(): void
    {
        [$customer, $reservation] = $this->fixture();
        $endpoint = '/api/v1/customer/notifications';
        $this->actingAs($customer);
        $this->travelTo($reservation->pickup_deadline->copy()->subMinutes(30)->subSecond());
        $this->getJson($endpoint)->assertJsonCount(2, 'data');
        $this->travel(1)->seconds();
        app(\App\Actions\Reservation\RecordPickupReminders::class)->execute();
        $reminder = $this->getJson($endpoint)->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.event', 'pickup_reminder')
            ->assertJsonPath('data.0.deadline', $reservation->pickup_deadline->toISOString())
            ->assertJsonPath('data.0.occurred_at', now()->startOfSecond()->toISOString())->json('data.0.id');
        $this->patchJson($endpoint.'/'.$reminder, ['action' => 'dismiss'])->assertOk();
        $this->getJson($endpoint)->assertJsonCount(2, 'data');
        $this->assertDatabaseCount('reservation_notifications', 3);
    }

    public function test_expiry_requests_one_full_refund_and_waits_for_stripe_success(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $payment->forceFill(['stripe_payment_intent_id' => 'pi_test_expiry', 'paid_at' => now()])->save();
        $refund = ['object' => 'refund', 'id' => 're_test_expiry', 'payment_intent' => 'pi_test_expiry',
            'currency' => 'usd', 'amount' => 592, 'status' => 'pending'];
        $http = $this->createMock(ClientInterface::class);
        $calls = [];
        $http->expects($this->exactly(3))->method('request')->willReturnCallback(
            function ($method, $url, $headers, $params) use (&$calls, $payment, $refund) {
                $calls[] = $method;
                if (count($calls) === 1) {
                    $this->assertStringEndsWith('/v1/refunds', $url);
                    $this->assertSame('pi_test_expiry', $params['payment_intent']);
                    return [json_encode(['object' => 'list', 'data' => [], 'has_more' => false, 'url' => '/v1/refunds'], JSON_THROW_ON_ERROR), 200, []];
                }
                if ($method === 'post') {
                    $this->assertSame(592, $params['amount']);
                    $this->assertNotEmpty(array_filter($headers, fn ($header) => str_contains($header, 'mawjood-expiry-refund-'.$payment->checkout_key)));
                } else {
                    $this->assertStringEndsWith('/v1/refunds/re_test_expiry', $url);
                }
                return [json_encode($refund, JSON_THROW_ON_ERROR), 200, []];
            },
        );
        ApiRequestor::setHttpClient($http);

        $this->travelTo($reservation->pickup_deadline->copy()->subSecond());
        $this->artisan('reservations:refund-expired')->assertSuccessful();
        $this->assertSame([], $calls);
        $this->travel(1)->seconds();
        $this->artisan('reservations:expire')->expectsOutput('Expired 1 reservation(s).')->assertSuccessful();
        $this->artisan('reservations:refund-expired')->assertSuccessful();
        $this->artisan('reservations:refund-expired')->assertSuccessful();
        $this->assertSame(['get', 'post', 'get'], $calls);
        $this->assertSame('re_test_expiry', $payment->fresh()->expiry_refund_id);
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);

        $failed = array_replace($refund, ['status' => 'failed']);
        $this->webhook($failed, type: 'refund.updated')->assertNoContent();
        $this->assertSame('failed', $payment->fresh()->expiry_refund_status);
        $this->assertDatabaseHas('reservation_notifications', ['reservation_id' => $reservation->id, 'event' => 'refund_review']);
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);
        $succeeded = array_replace($refund, ['status' => 'succeeded']);
        $this->webhook($succeeded, type: 'refund.updated')->assertNoContent();
        $this->webhook($succeeded, type: 'refund.updated')->assertNoContent();
        $this->webhook($failed, type: 'refund.updated')->assertNoContent();
        $this->artisan('reservations:refund-expired')->assertSuccessful();
        $this->assertSame('succeeded', $payment->fresh()->expiry_refund_status);
        $notices = $this->actingAs($customer)->getJson('/api/v1/customer/notifications')->assertOk()->json('data');
        $this->assertCount(1, array_filter($notices, fn ($notice) => $notice['event'] === 'refunded' && $notice['refunded_after_expiry']));
        $this->getJson('/api/v1/reservations/'.$reservation->id)->assertOk()
            ->assertJsonPath('data.payment_refund.amount_usd_cents', 592);
    }

    public function test_expired_unpaid_and_collected_card_reservations_are_not_refunded(): void
    {
        [$customer, $collected] = $this->fixture();
        $this->pendingPayment($collected)->update(['paid_at' => now()]);
        $collected->update(['status' => ReservationStatus::Completed]);
        $unpaid = $collected->replicate()->forceFill([
            'code' => 'SANDTEST05', 'idempotency_key' => 'sandbox-unpaid-expiry', 'status' => ReservationStatus::Confirmed,
        ]);
        $unpaid->save();
        ReservationSandboxPayment::create([
            'reservation_id' => $unpaid->id, 'checkout_key' => 'd08c797b-9802-4fb3-8b21-49d9bb05bb13',
            'stripe_session_id' => 'cs_test_unpaid_expiry', 'usd_cents' => 592, 'expires_at' => now()->addHour(),
        ]);
        $this->travelTo($collected->pickup_deadline);
        $http = $this->createMock(ClientInterface::class);
        $http->expects($this->never())->method('request');
        ApiRequestor::setHttpClient($http);
        $this->artisan('reservations:expire')->expectsOutput('Expired 1 reservation(s).')->assertSuccessful();
        $this->artisan('reservations:refund-expired')->assertSuccessful();
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);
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
            ->assertJsonPath('data.1.stripe_sandbox.can_start', true);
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

    public function test_completed_cash_pickups_are_paid_without_creating_stripe_payments(): void
    {
        [$customer, $reservation] = $this->fixture();
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($reservation->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);

        foreach ([null, 'cash'] as $method) {
            $reservation->forceFill(['status' => ReservationStatus::Completed, 'pickup_payment_method' => $method])->save();
            foreach (['admin' => $admin, 'pharmacy-operations' => $owner] as $portal => $user) {
                $this->app['auth']->forgetGuards();
                $base = "/api/v1/{$portal}/reservations";
                $params = $portal === 'admin' ? '?sort=payment' : '?pharmacy_id='.$reservation->pharmacy_id;
                $this->actingAs($user, 'web')->getJson($base.$params)->assertOk()->assertJsonPath('data.0.payment_status', 'cash_paid');
                $this->getJson($base.'/'.$reservation->id)->assertOk()->assertJsonPath('data.payment_status', 'cash_paid');
            }
            $this->app['auth']->forgetGuards();
            $this->actingAs($customer, 'web')->getJson('/api/v1/reservations?status=past')
                ->assertOk()->assertJsonPath('data.0.payment_status', 'cash_paid');
            $this->assertFalse($reservation->sandboxPayment()->exists());
        }
    }

    public function test_owner_sees_verified_payment_and_refund_status_without_stripe_identifiers(): void
    {
        [$customer, $reservation] = $this->fixture();
        $owner = User::factory()->create(['platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $owner->pharmacies()->attach($reservation->pharmacy_id, ['role' => 'owner', 'is_active' => true]);
        $base = '/api/v1/pharmacy-operations/reservations';
        $detail = $base.'/'.$reservation->id;
        $list = $base.'?pharmacy_id='.$reservation->pharmacy_id;
        $this->actingAs($owner, 'web')->getJson($detail)->assertOk()->assertJsonPath('data.payment_status', null);

        $reservation->forceFill(['pickup_payment_method' => 'card'])->save();
        $payment = $this->pendingPayment($reservation);
        $this->getJson($list)->assertOk()->assertJsonPath('data.0.payment_status', 'card_pending');
        $this->getJson($list.'&payment=awaiting')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson($list.'&payment=card')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson($detail)->assertOk()->assertJsonPath('data.payment_status', 'card_pending');

        $payment->forceFill(['paid_at' => now()])->save();
        $this->getJson($list)->assertOk()->assertJsonPath('data.0.payment_status', 'card_paid')
            ->assertJsonMissingPath('data.0.stripe_session_id');
        $this->getJson($detail)->assertOk()->assertJsonPath('data.payment_status', 'card_paid')
            ->assertJsonMissingPath('data.stripe_payment_intent_id');

        $unpaid = $reservation->replicate()->forceFill(['code' => 'SANDUNPAID', 'idempotency_key' => 'owner-pay-unpaid',
            'pickup_payment_method' => null]);
        $unpaid->save();
        $admin = User::factory()->create(['platform_role' => PlatformRole::Admin, 'is_active' => true]);
        $this->app['auth']->forgetGuards();
        $adminList = '/api/v1/admin/reservations?sort=payment&direction=desc';
        $this->actingAs($admin, 'web')->getJson($adminList.'&payment=card')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.card_amount_cents', $payment->usd_cents);
        $payment->forceFill(['expiry_refund_status' => 'failed'])->save();
        $this->getJson($adminList.'&payment=review')->assertOk()->assertJsonPath('refund_reviews', 1)
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.refund_status', 'failed');
        $payment->forceFill(['expiry_refund_status' => null])->save();
        $this->actingAs($admin, 'web')->getJson($adminList)->assertOk()
            ->assertJsonPath('data.0.id', $reservation->id)->assertJsonPath('data.0.payment_status', 'card_paid')
            ->assertJsonPath('data.1.payment_status', null)->assertJsonMissingPath('data.0.stripe_session_id');
        $this->app['auth']->forgetGuards();
        $this->actingAs($owner, 'web');

        $payment->forceFill(['expiry_refund_status' => 'partial'])->save();
        $this->getJson($detail)->assertOk()->assertJsonPath('data.payment_status', 'card_partially_refunded');
        $payment->forceFill(['expiry_refund_status' => 'succeeded'])->save();
        $this->getJson($list.'&search='.$reservation->code)->assertOk()->assertJsonPath('data.0.payment_status', 'card_refunded');
        $this->getJson($detail)->assertOk()->assertJsonPath('data.payment_status', 'card_refunded');
        $this->app['auth']->forgetGuards();
        $this->actingAs($customer, 'web')->getJson($detail)->assertForbidden();
    }

    public function test_active_card_partial_refund_goes_to_review_once_and_never_marks_a_full_refund(): void
    {
        [$customer, $reservation] = $this->fixture();
        $reservation->forceFill(['pickup_payment_method' => 'card'])->save();
        $payment = $this->pendingPayment($reservation);
        $payment->update(['paid_at' => now(), 'stripe_payment_intent_id' => 'pi_partial']);
        $refund = ['object' => 'refund', 'id' => 're_partial', 'payment_intent' => 'pi_partial',
            'currency' => 'usd', 'amount' => 100, 'status' => 'succeeded'];
        foreach ([0, -1, 593] as $amount) {
            $this->webhook(array_replace($refund, ['amount' => $amount]), type: 'refund.updated')->assertNoContent();
            $this->assertNull($payment->fresh()->expiry_refund_status);
        }
        $this->webhook($refund, type: 'refund.created')->assertNoContent();
        $this->webhook($refund, type: 'refund.updated')->assertNoContent();
        $this->assertSame('partial', $payment->fresh()->expiry_refund_status);
        $this->assertSame(1, \App\Models\ReservationNotification::where('reservation_id', $reservation->id)->where('event', 'refund_review')->count());
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);
        $this->actingAs($customer)->getJson('/api/v1/reservations/'.$reservation->id)
            ->assertOk()->assertJsonPath('data.payment_status', 'card_partially_refunded');
    }

    public function test_late_refund_failure_supersedes_success_and_is_not_reversed_by_redelivery(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $payment->update(['paid_at' => now(), 'stripe_payment_intent_id' => 'pi_delayed']);
        $refund = ['object' => 'refund', 'id' => 're_delayed', 'payment_intent' => 'pi_delayed',
            'currency' => 'usd', 'amount' => 592, 'status' => 'succeeded'];
        $this->webhook($refund, type: 'refund.created')->assertNoContent();
        $failed = array_replace($refund, ['status' => 'failed']);
        $this->webhook($failed, false, 'refund.failed')->assertBadRequest();
        foreach (['id' => 're_other', 'amount' => 591, 'currency' => 'eur', 'payment_intent' => 'pi_other'] as $key => $value) {
            $this->webhook(array_replace($failed, [$key => $value]), type: 'refund.failed')->assertNoContent();
        }
        $this->assertSame('succeeded', $payment->fresh()->expiry_refund_status);
        $this->webhook($failed, type: 'refund.failed')->assertNoContent();
        $this->webhook($failed, type: 'refund.failed')->assertNoContent();
        $this->webhook($refund, type: 'refund.created')->assertNoContent();
        $this->webhook($refund, type: 'refund.updated')->assertNoContent();
        $this->assertSame('failed', $payment->fresh()->expiry_refund_status);
        $events = $this->actingAs($customer)->getJson('/api/v1/customer/notifications')->assertOk()->json('data');
        $this->assertCount(1, array_filter($events, fn ($row) => $row['event'] === 'refund_review'));
        $this->assertCount(0, array_filter($events, fn ($row) => $row['event'] === 'refunded'));
        $this->getJson('/api/v1/reservations/'.$reservation->id)->assertOk()
            ->assertJsonPath('data.payment_refund', null);
    }

    public function test_refund_failure_arriving_first_is_not_overridden_by_an_older_success(): void
    {
        [$customer, $reservation] = $this->fixture();
        $payment = $this->pendingPayment($reservation);
        $payment->update(['paid_at' => now(), 'stripe_payment_intent_id' => 'pi_out_of_order']);
        $refund = ['object' => 'refund', 'id' => 're_out_of_order', 'payment_intent' => 'pi_out_of_order',
            'currency' => 'usd', 'amount' => 592, 'status' => 'failed'];
        $this->webhook($refund, type: 'refund.failed')->assertNoContent();
        $this->travel(-1)->minutes();
        $this->webhook(array_replace($refund, ['status' => 'succeeded']), type: 'refund.created')->assertNoContent();
        $this->assertSame('failed', $payment->fresh()->expiry_refund_status);
        $this->assertDatabaseMissing('reservation_notifications', ['event' => 'refunded']);
    }

    private function fixture(): array
    {
        $customer = User::factory()->create(['email' => 'stripe-demo@example.test', 'platform_role' => PlatformRole::Customer, 'is_active' => true]);
        $pharmacy = Pharmacy::forceCreate([
            'status' => 'active',
            'name_en' => 'Demo Pharmacy', 'name_ar' => 'صيدلية تجريبية',
            'license_no' => 'ORDINARY-PHARMACY-SANDBOX-TEST', 'address' => 'Fixture address',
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

    private function webhook(array $session, bool $validSignature = true, string $type = 'checkout.session.completed')
    {
        $body = json_encode(['type' => $type, 'created' => now()->timestamp, 'livemode' => false, 'data' => ['object' => $session]], JSON_THROW_ON_ERROR);
        $timestamp = time();
        $signature = hash_hmac('sha256', $timestamp.'.'.$body, $validSignature ? 'whsec_fixture' : 'whsec_incorrect');

        return $this->call('POST', self::WEBHOOK, server: [
            'CONTENT_TYPE' => 'application/json', 'HTTP_STRIPE_SIGNATURE' => "t=$timestamp,v1=$signature",
        ], content: $body);
    }
}
