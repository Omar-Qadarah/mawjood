<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;

final class CheckActiveReservations
{
    /** Run after idempotent retries, with the customer row locked. */
    public function execute(
        Builder $customerReservations,
        CarbonInterface $now,
        int $pharmacyId,
        array $quantities,
        array $data,
    ): void {
        $activeReservations = (clone $customerReservations)->where(fn ($active) => $active
            ->where(fn ($pending) => $pending->where('status', ReservationStatus::Pending->value)
                ->where('response_deadline', '>', $now))
            ->orWhere(fn ($confirmed) => $confirmed->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_deadline', '>', $now)));
        if ($activeReservations->count() >= 3) {
            throw new ReservationConflict('active_reservation_limit', 'You already have three active reservations.');
        }

        // Interactive clients send null first, then acknowledge the latest matching booking.
        // Keep this under the customer lock, after idempotent retries and before stock holds.
        if (array_key_exists('confirmed_duplicate_of', $data)) {
            $matches = (clone $activeReservations)->where('pharmacy_id', $pharmacyId)
                ->with('items')->orderByDesc('id')->get();
            $duplicate = $matches->first(fn (Reservation $booking) =>
                $booking->items->pluck('quantity', 'inventory_item_id')->sortKeys(SORT_NUMERIC)->all() === $quantities
            );
            if (!$duplicate && $data['confirmed_duplicate_of'] !== null) {
                throw new ReservationConflict('reservation_match_changed',
                    'The earlier reservation is no longer active. Review your request before sending it again.');
            }
            if ($duplicate && (int) $data['confirmed_duplicate_of'] !== $duplicate->id) {
                throw new ReservationConflict('duplicate_reservation',
                    'You already have an active reservation for these items.', ['reservation_id' => $duplicate->id]);
            }
        }
    }
}
