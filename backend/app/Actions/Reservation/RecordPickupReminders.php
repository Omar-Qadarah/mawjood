<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationStatus;
use Illuminate\Support\Facades\DB;

class RecordPickupReminders
{
    public function execute(?int $userId = null): void
    {
        $now = now();
        $due = DB::table('reservations')
            ->where('status', ReservationStatus::Confirmed->value)
            ->whereBetween('pickup_deadline', [$now, $now->copy()->addMinutes(30)])
            ->where('pickup_deadline', '>', $now)
            ->when($userId !== null, fn ($query) => $query->where('user_id', $userId))
            ->whereNotExists(fn ($query) => $query->from('reservation_notifications')
                ->whereColumn('reservation_id', 'reservations.id')->where('event', 'pickup_reminder'))
            ->select('id', 'user_id')
            ->selectRaw('? as event, DATE_SUB(pickup_deadline, INTERVAL 30 MINUTE)', ['pickup_reminder']);

        DB::table('reservation_notifications')->insertOrIgnoreUsing(['reservation_id', 'user_id', 'event', 'occurred_at'], $due);
    }
}
