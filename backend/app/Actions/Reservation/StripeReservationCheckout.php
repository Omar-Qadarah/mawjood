<?php

namespace App\Actions\Reservation;

use App\Models\Reservation;
use App\Models\ReservationSandboxPayment;
use App\Models\User;
use App\Support\StripeReservationSandbox;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\StripeClient;
use Symfony\Component\HttpKernel\Exception\HttpException;

class StripeReservationCheckout
{
    public function start(Reservation $reservation, User $customer): ?string
    {
        abort_unless(StripeReservationSandbox::allows($reservation, $customer), 404);
        $cents = StripeReservationSandbox::usdCents($reservation);
        abort_if($cents === null, 422, 'This total cannot be used in the Stripe demo.');

        $payment = DB::transaction(function () use ($reservation, $cents): ReservationSandboxPayment {
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            abort_unless(StripeReservationSandbox::canStart($reservation), 409, 'Stripe demo checkout requires a confirmed reservation with at least 31 minutes left.');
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
            $this->recordPaid($this->retrieve($payment->stripe_session_id));
        }
    }

    public function recordPaid(Session $session): void
    {
        $key = $session->metadata->mawjood_checkout_key ?? null;
        if ($session->payment_status !== 'paid' || ! is_string($key) || ! Str::isUuid($key)) {
            return;
        }

        DB::transaction(function () use ($session, $key): void {
            $payment = ReservationSandboxPayment::where('checkout_key', $key)->lockForUpdate()->first();
            if ($payment && ! $payment->paid_at && $this->matches($payment, $session)) {
                if ($payment->stripe_session_id === null) {
                    abort(503, 'The sandbox checkout is still being saved.');
                }
                $payment->update(['paid_at' => now()]);
            }
        });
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
            $session = $this->retrieve($payment->stripe_session_id);
        } catch (HttpException) {
            return true;
        }

        return ! $this->matches($payment, $session) || $session->status !== 'expired' || $session->payment_status !== 'unpaid';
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
            $session = $payment->stripe_session_id ? $this->retrieve($payment->stripe_session_id) : $this->create($payment);
            abort_unless($this->matches($payment, $session), 502, 'Stripe returned an unexpected sandbox session.');
            if ($payment->stripe_session_id === null) {
                $payment->update(['stripe_session_id' => $session->id]);
            }

            if ($session->payment_status === 'paid') {
                $payment->update(['paid_at' => now()]);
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

    private function create(ReservationSandboxPayment $payment): Session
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
                        'product_data' => ['name' => 'Mawjood fictional reservation demo (includes 5% service fee)'],
                    ],
                ]],
                'metadata' => ['mawjood_checkout_key' => $payment->checkout_key],
                'success_url' => $return.'&checkout=returned',
                'cancel_url' => $return.'&checkout=cancelled',
            ], ['idempotency_key' => 'mawjood-reservation-'.$payment->checkout_key]);
        } catch (ApiErrorException) {
            abort(502, 'Stripe sandbox is currently unavailable. Try again or pay at pickup.');
        }
    }

    private function retrieve(string $sessionId): Session
    {
        try {
            return $this->client()->checkout->sessions->retrieve($sessionId);
        } catch (ApiErrorException) {
            abort(502, 'Stripe sandbox is currently unavailable. Try again or pay at pickup.');
        }
    }

    private function client(): StripeClient
    {
        return new StripeClient(config('services.stripe_reservations.secret'));
    }

    private function matches(ReservationSandboxPayment $payment, Session $session): bool
    {
        return $session->livemode === false
            && is_string($session->id) && str_starts_with($session->id, 'cs_test_')
            && ($payment->stripe_session_id === null || $payment->stripe_session_id === $session->id)
            && $session->mode === 'payment'
            && $session->currency === 'usd'
            && $session->amount_total === $payment->usd_cents
            && ($session->metadata->mawjood_checkout_key ?? null) === $payment->checkout_key;
    }
}
