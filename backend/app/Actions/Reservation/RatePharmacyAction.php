<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\User;

final class RatePharmacyAction
{
    public function execute(Reservation $reservation, User $user, array $data): void
    {
        Reservation::query()->whereKey($reservation->id)->where('user_id', $user->id)
            ->where('status', ReservationStatus::Completed->value)->whereNull('pharmacy_score')
            ->update([
                'pharmacy_score' => $data['score'],
                'pharmacy_review_comment' => $data['comment'] ?? null,
                'pharmacy_reviewed_at' => now(),
            ]);

        $reservation->refresh();
    }
}
