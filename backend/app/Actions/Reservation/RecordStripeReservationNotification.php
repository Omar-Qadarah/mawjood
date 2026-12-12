<?php

namespace App\Actions\Reservation;

use App\Models\Reservation;
use App\Models\ReservationNotification;
use App\Models\ReservationSandboxPayment;
use Carbon\CarbonInterface;

class RecordStripeReservationNotification
{
    public function execute(ReservationSandboxPayment $payment, string $event, CarbonInterface $occurredAt): void
    {
        $customerId = Reservation::whereKey($payment->reservation_id)->value('user_id');

        ReservationNotification::firstOrCreate(
            ['reservation_id' => $payment->reservation_id, 'event' => $event],
            ['user_id' => $customerId, 'occurred_at' => $occurredAt],
        );
    }
}
