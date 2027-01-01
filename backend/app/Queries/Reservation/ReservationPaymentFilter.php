<?php

namespace App\Queries\Reservation;

use App\Enums\ReservationStatus;
use Illuminate\Database\Eloquent\Builder;

final class ReservationPaymentFilter
{
    public function apply(Builder $reservations, array $filters, bool $ownerView): ?int
    {
        $review = fn (Builder $payment) => $payment->whereIn('expiry_refund_status', ['partial', 'requires_action', 'failed', 'canceled']);
        $reviewCount = ! $ownerView && ! isset($filters['view'])
            ? (clone $reservations)->whereHas('sandboxPayment', $review)->count() : null;
        $paid = fn (Builder $payment) => $payment->whereNotNull('paid_at');
        match ($filters['payment'] ?? null) {
            'card' => $reservations->whereHas('sandboxPayment', $paid),
            'cash' => $reservations->where('status', ReservationStatus::Completed->value)
                ->whereDoesntHave('sandboxPayment', $paid)
                ->where(fn (Builder $q) => $q->whereNull('pickup_payment_method')->orWhere('pickup_payment_method', '!=', 'card')),
            'awaiting' => $reservations->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_payment_method', 'card')->where('pickup_deadline', '>', now())
                ->whereDoesntHave('sandboxPayment', $paid),
            'refunded' => $reservations->whereHas('sandboxPayment', fn (Builder $q) => $q->where('expiry_refund_status', 'succeeded')),
            'processing' => $reservations->whereHas('sandboxPayment', fn (Builder $q) => $q->where('expiry_refund_status', 'pending')),
            'review' => $reservations->whereHas('sandboxPayment', $review),
            default => null,
        };

        return $reviewCount;
    }
}
