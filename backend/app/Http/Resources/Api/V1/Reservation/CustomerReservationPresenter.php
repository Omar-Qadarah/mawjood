<?php

namespace App\Http\Resources\Api\V1\Reservation;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\User;
use App\Support\CustomerCancellation;
use App\Support\StripeReservationSandbox;

final class CustomerReservationPresenter
{
    public function summary(Reservation $reservation, User $user): array
    {
        return [
            'id' => $reservation->id,
            'code' => $reservation->code,
            'status' => $reservation->status,
            'payment_status' => $reservation->paymentStatus(),
            'pharmacy' => $reservation->pharmacy?->name_en,
            'pharmacy_ar' => $reservation->pharmacy?->name_ar,
            'pharmacy_photo_url' => $reservation->pharmacy?->photoUrl('profile') ?? $reservation->pharmacy?->photoUrl('cover'),
            'pharmacy_contact_url' => $reservation->pharmacy?->contactPhone() !== null
                ? route('customer.pharmacies.profile', $reservation->pharmacy, absolute: false)
                : null,
            'created_at' => $reservation->created_at,
            'pricing' => $reservation->pricing(),
            'items' => $reservation->items->map(fn ($item) => [
                'medicine_name_snapshot' => $item->medicine_name_snapshot,
                'medicine_name_ar' => $item->inventoryItem?->medicine?->name_ar,
                'quantity' => $item->quantity,
            ])->all(),
            'payment' => $this->paymentSummary($reservation),
            'stripe_sandbox' => $reservation->status === ReservationStatus::Confirmed
                ? StripeReservationSandbox::summary($reservation, $user)
                : null,
            'pickup_code_state' => StripeReservationSandbox::pickupCodeState($reservation, $user),
            'customer_cancellation' => CustomerCancellation::availability($reservation),
            'customer_cancellation_reason' => $reservation->relationLoaded('cancellationAudit')
                ? ($reservation->cancellationAudit?->new_values['customer_cancellation_reason'] ?? null)
                : null,
            'decline_reason_code' => $reservation->decline_reason_code,
            'decline_message' => $reservation->customerDeclineMessage(),
            'receipt_url' => $reservation->status === ReservationStatus::Completed
                ? route('api.v1.reservations.receipt', ['reservation' => $reservation->id], absolute: false)
                : null,
        ];
    }

    private function paymentSummary(Reservation $reservation): ?array
    {
        $payment = $reservation->sandboxPayment;
        $stripePaid = $payment?->paid_at !== null;
        if (! $stripePaid && $reservation->status->isUnfulfilled()) {
            return null;
        }

        $pricing = $reservation->pricing();

        return [
            'method' => $stripePaid ? 'stripe_test' : 'pay_at_pickup',
            'stripe_amount_usd' => $stripePaid ? number_format($payment->usd_cents / 100, 2, '.', '') : null,
            'reservation_total' => $pricing['total'] ?? null,
            'reservation_currency' => $pricing['currency'] ?? null,
        ];
    }
}
