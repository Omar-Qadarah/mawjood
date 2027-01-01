<?php

namespace App\Integrations\Stripe;

use App\Models\ReservationSandboxPayment;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\StripeClient;

final class StripeCheckoutGateway
{
    public function create(ReservationSandboxPayment $payment): Session
    {
        abort_if($payment->expires_at->lte(now()->addMinutes(30)), 409,
            'The previous sandbox attempt could not be verified. Pay at pickup is available.');
        $return = rtrim(config('app.url'), '/').'/reserve?reservation='.$payment->reservation_id;
        try {
            return $this->client()->checkout->sessions->create([
                'mode' => 'payment',
                'allowed_payment_method_types' => ['card'],
                'expires_at' => $payment->expires_at->timestamp,
                'line_items' => [[
                    'quantity' => 1,
                    'price_data' => [
                        'currency' => 'usd',
                        'unit_amount' => $payment->usd_cents,
                        'product_data' => ['name' => 'Mawjood reservation · Simulated payment (includes 5% service fee)'],
                    ],
                ]],
                'metadata' => ['mawjood_checkout_key' => $payment->checkout_key],
                'payment_intent_data' => ['metadata' => ['mawjood_checkout_key' => $payment->checkout_key]],
                'success_url' => $return.'&checkout=returned',
                'cancel_url' => $return.'&checkout=cancelled',
            ], ['idempotency_key' => 'mawjood-reservation-'.$payment->checkout_key]);
        } catch (ApiErrorException) {
            abort(502, 'Stripe sandbox is currently unavailable. Try again or pay at pickup.');
        }
    }

    public function retrieve(string $sessionId, array $expand = []): Session
    {
        try {
            return $this->client()->checkout->sessions->retrieve($sessionId, $expand === [] ? [] : ['expand' => $expand]);
        } catch (ApiErrorException) {
            abort(502, 'Stripe sandbox is currently unavailable. Try again or pay at pickup.');
        }
    }

    public function matches(ReservationSandboxPayment $payment, Session $session): bool
    {
        return $session->livemode === false
            && is_string($session->id) && str_starts_with($session->id, 'cs_test_')
            && ($payment->stripe_session_id === null || $payment->stripe_session_id === $session->id)
            && $session->mode === 'payment'
            && $session->currency === 'usd'
            && $session->amount_total === $payment->usd_cents
            && ($session->metadata->mawjood_checkout_key ?? null) === $payment->checkout_key;
    }

    private function client(): StripeClient
    {
        return new StripeClient(config('services.stripe_reservations.secret'));
    }

    public function sessionsForIntent(string $intent): iterable
    {
        return $this->client()->checkout->sessions->all(['payment_intent' => $intent, 'limit' => 1])->data;
    }

    public function refunds(): \Stripe\Service\RefundService
    {
        return $this->client()->refunds;
    }
}
