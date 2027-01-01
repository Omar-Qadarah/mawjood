<?php

namespace App\Actions\Reservation;

use App\Integrations\Stripe\StripeCheckoutGateway;
use App\Models\ReservationNotification;
use App\Models\ReservationSandboxPayment;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Stripe\Exception\ApiErrorException;
use Stripe\PaymentIntent;
use Stripe\Refund;

final class ProcessStripeRefund
{
    public function __construct(
        private readonly StripeCheckoutGateway $gateway,
        private readonly RecordStripeReservationNotification $notifications,
        private readonly RecordStripePayment $payments,
    ) {}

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
                $sessions = $this->gateway->sessionsForIntent($intent);
            } catch (ApiErrorException) {
                abort(502, 'Stripe sandbox is currently unavailable.');
            }
            foreach ($sessions as $session) {
                $this->payments->recordPaid($session);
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
            $this->payments->recordPaid($this->gateway->retrieve($payment->stripe_session_id));
            $payment->refresh();
        }
        $intent = $payment->stripe_payment_intent_id;
        if (! $intent) {
            throw new RuntimeException('The saved Stripe checkout has no verified PaymentIntent.');
        }

        $this->notifications->execute($payment, 'refund_started', now());
        $refunds = $this->gateway->refunds();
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
                DB::transaction(function () use ($payment): void {
                    $saved = ReservationSandboxPayment::lockForUpdate()->findOrFail($payment->id);
                    if ($saved->expiry_refund_status !== 'succeeded') {
                        $saved->forceFill(['expiry_refund_status' => 'partial'])->save();
                        $this->notifications->execute($saved, 'refund_review', now());
                    }
                });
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
            if ($refund->status === 'succeeded') {
                $this->recordRefund($refund, now()->timestamp);

                return;
            }
            if (in_array($saved->expiry_refund_status, ['failed', 'canceled'], true)) {
                return;
            }
            $saved->forceFill(['expiry_refund_id' => $refund->id, 'expiry_refund_status' => $refund->status])->save();
            if (in_array($refund->status, ['failed', 'canceled', 'requires_action'], true)) {
                $this->notifications->execute($saved, 'refund_review', now());
            }
        });

        return $refund->status;
    }
}
