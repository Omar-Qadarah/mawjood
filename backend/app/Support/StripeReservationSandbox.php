<?php

namespace App\Support;

use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\ReservationSandboxPayment;
use App\Models\User;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

final class StripeReservationSandbox
{
    public static function enabled(): bool
    {
        return app()->environment('local', 'testing')
            && config('services.stripe_reservations.enabled') === true
            && str_starts_with((string) config('services.stripe_reservations.secret'), 'sk_test_')
            && str_starts_with((string) config('services.stripe_reservations.webhook_secret'), 'whsec_');
    }

    public static function allows(Reservation $reservation, User $user): bool
    {
        return self::enabled()
            && $user->is_active && $user->platform_role === PlatformRole::Customer
            && (int) $reservation->user_id === (int) $user->id;
    }

    public static function canStart(Reservation $reservation): bool
    {
        return $reservation->status === ReservationStatus::Confirmed
            && ! $reservation->pickupCodeLocked()
            && $reservation->pickup_payment_method !== 'cash'
            && $reservation->pickup_deadline?->gt(now()->addMinutes(31));
    }

    public static function usdCents(Reservation $reservation): ?int
    {
        $pricing = $reservation->pricing();
        if (($pricing['currency'] ?? null) !== 'JOD') {
            return null;
        }

        // Convene's fixed conversion is only used to display and charge fictional USD in the sandbox.
        $amount = BigDecimal::of($pricing['total'])->multipliedBy('141')->toScale(0, RoundingMode::HalfUp);

        return $amount->isLessThan(50) || $amount->isGreaterThan(99999999) ? null : $amount->toInt();
    }

    public static function summary(Reservation $reservation, User $customer): ?array
    {
        if (! self::allows($reservation, $customer) || ($cents = self::usdCents($reservation)) === null) {
            return null;
        }

        $payment = $reservation->relationLoaded('sandboxPayment')
            ? $reservation->sandboxPayment
            : ReservationSandboxPayment::where('reservation_id', $reservation->id)->first();
        $cents = $payment?->usd_cents ?? $cents;

        return [
            'can_start' => self::canStart($reservation) && ! $payment?->paid_at,
            'can_refresh' => $payment?->stripe_session_id !== null && ! $payment?->paid_at,
            'paid' => $payment?->paid_at !== null,
            'last_attempt_failed' => $payment?->stripe_session_id && ! $payment->paid_at
                && ReservationNotification::where('reservation_id', $reservation->id)->where('event', 'payment_failed')->exists(),
            'amount_usd' => sprintf('%d.%02d', intdiv($cents, 100), $cents % 100),
        ];
    }

    public static function pickupCodeState(Reservation $reservation, User $customer): string
    {
        if ($reservation->sandboxPayment?->refundBlocksPickup()) {
            return 'refund_blocked';
        }
        if ($reservation->status === ReservationStatus::Confirmed && $reservation->pickupCodeLocked()) {
            return 'locked';
        }
        if ($reservation->pickup_payment_method === 'card') {
            return $reservation->sandboxPayment?->paid_at ? 'available' : 'awaiting_payment';
        }
        if ($reservation->pickup_payment_method === null && (self::summary($reservation, $customer)['can_start'] ?? false)) {
            return 'choose';
        }

        return 'available';
    }
}
