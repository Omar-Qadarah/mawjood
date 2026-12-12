<?php

namespace App\Observers;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\ReservationNotification;
use Carbon\CarbonInterface;

class ReservationNotificationObserver
{
    public function created(Reservation $reservation): void
    {
        $this->record($reservation, ReservationStatus::Pending, $reservation->created_at ?? now());
        $status = $reservation->status;
        if ($status instanceof ReservationStatus && $status !== ReservationStatus::Pending && $reservation->status_changed_at !== null) {
            $this->record($reservation, $status, $reservation->status_changed_at);
        }
    }

    public function updated(Reservation $reservation): void
    {
        if ($reservation->wasChanged('status')) {
            $this->record($reservation, $reservation->status, $reservation->status_changed_at ?? now());
        }
    }

    private function record(Reservation $reservation, ReservationStatus $event, CarbonInterface $when): void
    {
        ReservationNotification::query()->firstOrCreate(
            ['reservation_id' => $reservation->id, 'event' => $event->value],
            ['user_id' => $reservation->user_id, 'occurred_at' => $when],
        );
    }
}
