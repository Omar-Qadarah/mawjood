<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\User;
use App\Support\StripeReservationSandbox;
use Illuminate\Support\Facades\DB;

class IssuePickupCodeAction
{
    public function execute(Reservation $reservation, User $customer, bool $chooseCash = false): string
    {
        abort_unless($customer->is_active && (int) $reservation->user_id === (int) $customer->id, 404);

        return DB::transaction(function () use ($reservation, $customer, $chooseCash): string {
            $buyer = User::query()->lockForUpdate()->findOrFail($customer->id, ['id', 'is_active']);
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            abort_unless($buyer->is_active && $reservation->pharmacy()->searchable()->sharedLock()->first(['id']),
                409, 'The customer and pharmacy must both be active.');
            abort_unless($reservation->status === ReservationStatus::Confirmed && $reservation->pickup_deadline?->isFuture(),
                409, 'A pickup code is only available during the confirmed pickup window.');
            $reservation->setRelation('sandboxPayment', $reservation->sandboxPayment()->lockForUpdate()->first());
            $payment = StripeReservationSandbox::pickupCodeState($reservation, $customer);
            abort_if($payment === 'refund_blocked', 409, 'Pickup is unavailable because of a card refund.');
            abort_if($payment === 'locked', 409, 'The pickup code attempt limit has been reached.');
            abort_if($payment === 'awaiting_payment', 409, 'Stripe must confirm the card payment before a pickup code is available.');
            abort_if($payment === 'choose' && ! $chooseCash, 409, 'Choose how to pay before requesting a pickup code.');
            if ($payment === 'choose') {
                $reservation->forceFill(['pickup_payment_method' => 'cash'])->save();
            }
            if ($reservation->pickup_code_secret !== null) {
                return $reservation->pickup_code_secret;
            }

            do {
                $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
                $hash = $reservation->hashPickupCode($code);
            } while ($hash === $reservation->pickup_code_hash);
            $reservation->forceFill(['pickup_code_hash' => $hash, 'pickup_code_secret' => $code])->save();

            return $code;
        }, attempts: 3);
    }
}
