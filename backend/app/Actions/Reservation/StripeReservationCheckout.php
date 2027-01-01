<?php

namespace App\Actions\Reservation;

use App\Integrations\Stripe\StripeCheckoutGateway;
use App\Models\Reservation;
use App\Models\ReservationSandboxPayment;
use App\Models\User;
use App\Support\StripeReservationSandbox;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Checkout\Session;
use Stripe\PaymentIntent;
use Stripe\Refund;
use Symfony\Component\HttpKernel\Exception\HttpException;

class StripeReservationCheckout
{
    public function __construct(
        private readonly StripeCheckoutGateway $gateway,
        private readonly RecordStripePayment $payments,
        private readonly ProcessStripeRefund $refunds,
    ) {}

    public function start(Reservation $reservation, User $customer): ?string
    {
        abort_unless(StripeReservationSandbox::allows($reservation, $customer), 404);
        $cents = StripeReservationSandbox::usdCents($reservation);
        abort_if($cents === null, 422, 'This total cannot be used in Stripe checkout.');

        $payment = DB::transaction(function () use ($reservation, $cents): ReservationSandboxPayment {
            $buyer = User::query()->lockForUpdate()->findOrFail($reservation->user_id, ['id', 'is_active']);
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            abort_unless($buyer->is_active && $reservation->pharmacy()->searchable()->sharedLock()->first(['id']),
                409, 'The customer and pharmacy must both be active.');
            abort_unless(StripeReservationSandbox::canStart($reservation), 409, 'Stripe checkout requires a confirmed reservation with at least 31 minutes left.');
            if ($reservation->pickup_payment_method !== 'card') {
                $reservation->forceFill(['pickup_payment_method' => 'card',
                    'pickup_code_hash' => null, 'pickup_code_secret' => null, 'pickup_attempts' => 0])->save();
            }
            return ReservationSandboxPayment::firstOrCreate(['reservation_id' => $reservation->id], [
                'checkout_key' => (string) Str::uuid(),
                'usd_cents' => $cents,
                'expires_at' => now()->addHour()->min($reservation->pickup_deadline),
            ]);
        });

        for ($attempt = 0; $attempt < 2; $attempt++) {
            $url = $this->checkoutUrl($reservation, $payment);
            if ($url !== false) {
                return $url;
            }
        }

        abort(409, 'The previous sandbox checkout expired. Try again.');
    }

    public function reconcile(Reservation $reservation, User $customer): void
    {
        abort_unless(StripeReservationSandbox::allows($reservation, $customer), 404);
        $payment = ReservationSandboxPayment::where('reservation_id', $reservation->id)->first();
        if ($payment?->stripe_session_id && ! $payment->paid_at) {
            $session = $this->gateway->retrieve($payment->stripe_session_id, ['payment_intent']);
            if (! $this->gateway->matches($payment, $session)) {
                return;
            }
            $intent = $session->payment_intent ?? null;
            if ($session->payment_status === 'paid') {
                $this->recordPaid($session);
            } elseif ($intent instanceof PaymentIntent && ($intent->last_payment_error ?? null) !== null) {
                $this->recordFailure($intent, now()->timestamp);
            }
        }
    }

    public function recordPaid(Session $session): void
    {
        $this->payments->recordPaid($session);
    }

    public function recordFailure(PaymentIntent $intent, int $created): void
    {
        $this->payments->recordFailure($intent, $created);
    }

    public function recordRefund(Refund $refund, int $created, bool $failedEvent = false): void
    {
        $this->refunds->recordRefund($refund, $created, $failedEvent);
    }

    public function refundExpiredPayment(ReservationSandboxPayment $payment): string
    {
        return $this->refunds->refundExpiredPayment($payment);
    }

    public function blocksCustomerCancellation(ReservationSandboxPayment $payment): bool
    {
        if ($payment->blocksCancellationLocally()) {
            return true;
        }
        if ($payment->stripe_session_id === null) {
            return false;
        }
        if (! StripeReservationSandbox::enabled()) {
            return true;
        }

        // A delayed webhook can leave the local record unpaid after the checkout expires.
        try {
            $session = $this->gateway->retrieve($payment->stripe_session_id);
        } catch (HttpException) {
            return true;
        }

        return ! $this->gateway->matches($payment, $session) || $session->status !== 'expired' || $session->payment_status !== 'unpaid';
    }

    private function checkoutUrl(Reservation $reservation, ReservationSandboxPayment $payment): string|false|null
    {
        return DB::transaction(function () use ($reservation, $payment): string|false|null {
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            $payment = ReservationSandboxPayment::query()->lockForUpdate()->findOrFail($payment->id);
            if ($payment->paid_at) {
                return null;
            }

            abort_unless(StripeReservationSandbox::canStart($reservation), 409, 'The sandbox checkout window has closed.');
            $session = $payment->stripe_session_id ? $this->gateway->retrieve($payment->stripe_session_id) : $this->gateway->create($payment);
            abort_unless($this->gateway->matches($payment, $session), 502, 'Stripe returned an unexpected sandbox session.');
            if ($payment->stripe_session_id === null) {
                $payment->update(['stripe_session_id' => $session->id]);
            }

            if ($session->payment_status === 'paid') {
                $this->payments->savePaid($payment, $session);
                return null;
            }

            if ($session->status === 'expired' && $session->payment_status === 'unpaid') {
                $payment->update([
                    'checkout_key' => (string) Str::uuid(),
                    'stripe_session_id' => null,
                    'expires_at' => now()->addHour()->min($reservation->pickup_deadline),
                ]);
                return false;
            }

            abort_unless($session->status === 'open' && is_string($session->url)
                && str_starts_with($session->url, 'https://checkout.stripe.com/'),
                409, 'Stripe is still processing the sandbox payment. Refresh the status shortly.');

            return $session->url;
        });
    }
}
