<?php

namespace App\Actions\Reservation;

use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\ReservationSandboxPayment;
use App\Models\User;
use App\Support\StripeReservationSandbox;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Stripe\Checkout\Session;
use Stripe\Exception\ApiErrorException;
use Stripe\PaymentIntent;
use Stripe\Refund;
use Stripe\StripeClient;
use Symfony\Component\HttpKernel\Exception\HttpException;

class StripeReservationCheckout
{
    public function __construct(private RecordStripeReservationNotification $notifications) {}

    public function start(Reservation $reservation, User $customer): ?string
    {
        abort_unless(StripeReservationSandbox::allows($reservation, $customer), 404);
        $cents = StripeReservationSandbox::usdCents($reservation);
        abort_if($cents === null, 422, 'This total cannot be used in Stripe checkout.');

        $payment = DB::transaction(function () use ($reservation, $cents): ReservationSandboxPayment {
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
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
            $session = $this->retrieve($payment->stripe_session_id, ['payment_intent']);
            if (! $this->matches($payment, $session)) {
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
        $key = $session->metadata->mawjood_checkout_key ?? null;
        if ($session->payment_status !== 'paid' || ! is_string($key) || ! Str::isUuid($key)) {
            return;
        }

        DB::transaction(function () use ($session, $key): void {
            $payment = ReservationSandboxPayment::where('checkout_key', $key)->lockForUpdate()->first();
            if ($payment && $this->matches($payment, $session)) {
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

    public function recordRefund(Refund $refund, int $created, bool $failedEvent = false): void
    {
        $intent = $refund->payment_intent ?? null;
        $confirmedAt = CarbonImmutable::createFromTimestampUTC(min($created, now()->timestamp));
        if (! in_array($refund->status, ['pending', 'succeeded', 'requires_action', 'failed', 'canceled'], true)
            || ! is_string($refund->id) || ! str_starts_with($refund->id, 're_') || $refund->currency !== 'usd'
            || ! is_string($intent) || ! str_starts_with($intent, 'pi_')) {
            return;
        }

        if (! ReservationSandboxPayment::where('stripe_payment_intent_id', $intent)->exists()
            && ReservationSandboxPayment::whereNull('stripe_payment_intent_id')->whereNotNull('stripe_session_id')->exists()) {
            // Older checkouts did not save their PaymentIntent. Recover the link using Stripe's session lookup.
            try {
                $sessions = $this->client()->checkout->sessions->all(['payment_intent' => $intent, 'limit' => 1]);
            } catch (ApiErrorException) {
                abort(502, 'Stripe sandbox is currently unavailable.');
            }
            foreach ($sessions->data as $session) {
                $this->recordPaid($session);
            }
        }

        DB::transaction(function () use ($refund, $intent, $confirmedAt, $failedEvent): void {
            $payment = ReservationSandboxPayment::where('stripe_payment_intent_id', $intent)->lockForUpdate()->first();
            if (! $payment?->paid_at || ! is_int($refund->amount) || $refund->amount <= 0
                || $refund->amount > $payment->usd_cents) {
                return;
            }
            if ($failedEvent) {
                if ($refund->status !== 'failed' || $payment->usd_cents !== $refund->amount
                    || ($payment->expiry_refund_id !== null && $payment->expiry_refund_id !== $refund->id)) {
                    return;
                }
                $payment->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => 'failed'])->save();
                ReservationNotification::where('reservation_id', $payment->reservation_id)
                    ->where('event', 'refunded')->whereNull('dismissed_at')->update(['dismissed_at' => now()]);
                $this->notifications->execute($payment, 'refund_review', $confirmedAt);

                return;
            }
            if ($payment->expiry_refund_status === 'succeeded') {
                return;
            }
            // A signed failure can reverse an earlier success. Ignore replays for that same refund.
            if ($payment->expiry_refund_status === 'failed' && $payment->expiry_refund_id === $refund->id
                && ReservationNotification::where('reservation_id', $payment->reservation_id)
                    ->where(fn ($events) => $events->where('event', 'refunded')
                        ->orWhere(fn ($review) => $review->where('event', 'refund_review')->where('occurred_at', '>', $confirmedAt)))
                    ->exists()) {
                return;
            }
            if ($refund->amount < $payment->usd_cents) {
                if ($refund->status === 'succeeded' && $payment->expiry_refund_status === null
                    && $payment->reservation->pickup_payment_method === 'card') {
                    $payment->forceFill(['expiry_refund_status' => 'partial'])->save();
                    $this->notifications->execute($payment, 'refund_review', $confirmedAt);
                }
                return;
            }
            if (in_array($refund->status, ['pending', 'requires_action'], true)) {
                if ($payment->expiry_refund_status === null || ($payment->expiry_refund_status === 'pending'
                    && $payment->expiry_refund_id === $refund->id && $refund->status === 'requires_action')) {
                    $payment->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => $refund->status])->save();
                    if ($refund->status === 'requires_action') {
                        $this->notifications->execute($payment, 'refund_review', $confirmedAt);
                    }
                }
                return;
            }
            if ($refund->status === 'succeeded') {
                $payment->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => 'succeeded'])->save();
                $this->notifications->execute($payment, 'refunded', $confirmedAt);
            } elseif ($payment->expiry_refund_id === $refund->id && ! in_array($payment->expiry_refund_status, ['failed', 'canceled'], true)) {
                $payment->forceFill(['expiry_refund_status' => $refund->status])->save();
                $this->notifications->execute($payment, 'refund_review', $confirmedAt);
            }
        });
    }

    public function refundExpiredPayment(ReservationSandboxPayment $payment): string
    {
        if (! $payment->stripe_payment_intent_id && $payment->stripe_session_id) {
            $this->recordPaid($this->retrieve($payment->stripe_session_id));
            $payment->refresh();
        }
        $intent = $payment->stripe_payment_intent_id;
        if (! $intent) {
            throw new RuntimeException('The saved Stripe checkout has no verified PaymentIntent.');
        }

        $refunds = $this->client()->refunds;
        if ($payment->expiry_refund_id) {
            $refund = $refunds->retrieve($payment->expiry_refund_id);
        } else {
            // Recover an existing refund even when the Stripe idempotency key has aged out.
            $refund = null;
            $hasPartialRefund = false;
            foreach ($refunds->all(['payment_intent' => $intent, 'limit' => 100])->autoPagingIterator() as $existing) {
                if (in_array($existing->status, ['failed', 'canceled'], true)) {
                    continue;
                }
                if ($existing->amount === $payment->usd_cents) {
                    $refund = $existing;
                    break;
                }
                $hasPartialRefund = true;
            }
            if (! $refund && $hasPartialRefund) {
                $payment->forceFill(['expiry_refund_status' => 'partial'])->save();
                return 'partial';
            }

            $refund ??= $refunds->create([
                'payment_intent' => $intent,
                'amount' => $payment->usd_cents,
                'metadata' => ['mawjood_refund_reason' => 'pickup_deadline'],
            ], ['idempotency_key' => 'mawjood-expiry-refund-'.$payment->checkout_key]);
        }

        if (! is_string($refund->id) || ! str_starts_with($refund->id, 're_')
            || $refund->payment_intent !== $intent || $refund->currency !== 'usd' || $refund->amount !== $payment->usd_cents
            || ! in_array($refund->status, ['pending', 'requires_action', 'succeeded', 'failed', 'canceled'], true)) {
            throw new RuntimeException('Stripe returned an unexpected refund.');
        }

        DB::transaction(function () use ($payment, $refund): void {
            $saved = ReservationSandboxPayment::lockForUpdate()->findOrFail($payment->id);
            if ($saved->expiry_refund_status === 'succeeded') {
                return;
            }
            $saved->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => $refund->status])->save();
            if ($refund->amount < $payment->usd_cents) {
                if ($refund->status === 'succeeded' && $payment->expiry_refund_status === null
                    && $payment->reservation->pickup_payment_method === 'card') {
                    $payment->forceFill(['expiry_refund_status' => 'partial'])->save();
                    $this->notifications->execute($payment, 'refund_review', $confirmedAt);
                }
                return;
            }
            if (in_array($refund->status, ['pending', 'requires_action'], true)) {
                if ($payment->expiry_refund_status === null || ($payment->expiry_refund_status === 'pending'
                    && $payment->expiry_refund_id === $refund->id && $refund->status === 'requires_action')) {
                    $payment->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => $refund->status])->save();
                    if ($refund->status === 'requires_action') {
                        $this->notifications->execute($payment, 'refund_review', $confirmedAt);
                    }
                }
                return;
            }
            if ($refund->status === 'succeeded') {
                $this->recordRefund($refund, now()->timestamp);
            }
        });

        return $refund->status;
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
                $this->savePaid($payment, $session);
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

    private function savePaid(ReservationSandboxPayment $payment, Session $session): void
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

    private function retrieve(string $sessionId, array $expand = []): Session
    {
        try {
            return $this->client()->checkout->sessions->retrieve($sessionId, $expand === [] ? [] : ['expand' => $expand]);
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
