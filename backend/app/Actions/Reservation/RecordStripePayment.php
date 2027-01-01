<?php

namespace App\Actions\Reservation;

use App\Integrations\Stripe\StripeCheckoutGateway;
use App\Models\ReservationSandboxPayment;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Checkout\Session;
use Stripe\PaymentIntent;

final class RecordStripePayment
{
    public function __construct(
        private readonly StripeCheckoutGateway $gateway,
        private readonly RecordStripeReservationNotification $notifications,
    ) {}

    public function recordPaid(Session $session): void
    {
        $key = $session->metadata->mawjood_checkout_key ?? null;
        if ($session->payment_status !== 'paid' || ! is_string($key) || ! Str::isUuid($key)) {
            return;
        }

        DB::transaction(function () use ($session, $key): void {
            $payment = ReservationSandboxPayment::where('checkout_key', $key)->lockForUpdate()->first();
            if ($payment && $this->gateway->matches($payment, $session)) {
                if ($payment->stripe_session_id === null) {
                    abort(503, 'The sandbox checkout is still being saved.');
                }
                $this->savePaid($payment, $session);
            }
        });
    }

    public function recordFailure(PaymentIntent $intent, int $created): void
    {
        $key = $intent->metadata->mawjood_checkout_key ?? null;
        if ($intent->livemode !== false || $intent->currency !== 'usd' || ! is_string($key) || ! Str::isUuid($key)) {
            return;
        }

        DB::transaction(function () use ($intent, $key, $created): void {
            $payment = ReservationSandboxPayment::where('checkout_key', $key)->lockForUpdate()->first();
            if ($payment?->stripe_session_id && ! $payment->paid_at && $payment->usd_cents === $intent->amount) {
                $this->notifications->execute($payment, 'payment_failed', CarbonImmutable::createFromTimestamp($created));
            }
        });
    }

    public function savePaid(ReservationSandboxPayment $payment, Session $session): void
    {
        $intent = $session->payment_intent ?? null;
        if ($intent instanceof PaymentIntent) {
            $intent = $intent->id;
        }
        if (is_string($intent) && str_starts_with($intent, 'pi_')) {
            if ($payment->stripe_payment_intent_id && $payment->stripe_payment_intent_id !== $intent) {
                return;
            }
            $payment->stripe_payment_intent_id = $intent;
        }
        $payment->paid_at ??= now();
        $payment->save();
        $this->notifications->execute($payment, 'paid', $payment->paid_at);
    }
}
