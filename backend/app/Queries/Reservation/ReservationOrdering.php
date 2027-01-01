<?php

namespace App\Queries\Reservation;

use App\Actions\Pharmacy\OrderOwnerPage;
use App\Enums\ReservationStatus;
use App\Support\AdminTableSort;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class ReservationOrdering
{
    public function apply(Builder $reservations, Request $request, array $filters, bool $ownerView, bool $byCompletion): Builder
    {
        $reservations = AdminTableSort::apply($request, $reservations, [
            'code' => 'code',
            ...($ownerView ? [] : [
                'reservation' => 'id',
                'booked_at' => $byCompletion ? 'status_changed_at' : 'created_at',
                'pharmacy_ar' => DB::raw('(SELECT name_ar FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)'),
            ]),
            ...(!$ownerView || ($filters['view'] ?? null) === 'window' ? [
                'payment' => DB::query()->selectRaw("COALESCE(
                    (SELECT CASE expiry_refund_status
                        WHEN 'succeeded' THEN 'card_refunded'
                        WHEN 'partial' THEN 'card_partially_refunded'
                        ELSE 'card_paid' END
                     FROM reservation_sandbox_payments
                     WHERE reservation_id = reservations.id AND paid_at IS NOT NULL),
                    CASE
                        WHEN reservations.pickup_payment_method = 'card' THEN CASE
                            WHEN reservations.status = ? AND reservations.pickup_deadline > ? THEN 'card_pending'
                            ELSE 'card_unpaid' END
                        WHEN reservations.status = ? THEN 'cash_paid'
                    END
                )", [ReservationStatus::Confirmed->value, now(), ReservationStatus::Completed->value]),
            ] : []),
            'pharmacy' => \Illuminate\Support\Facades\DB::raw('(SELECT name_en FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)'),
            'status' => 'status',
            'deadline' => \Illuminate\Support\Facades\DB::raw("CASE WHEN status = 'pending' OR (status = 'expired' AND pickup_deadline IS NULL) THEN response_deadline WHEN status IN ('confirmed', 'expired') THEN pickup_deadline END"),
        ]);

        if ($ownerView && ($filters['view'] ?? null) === 'window') {
            OrderOwnerPage::apply($reservations, $request, false);
        } elseif ($ownerView && ($filters['view'] ?? null) === 'priorities') {
            $deadline = "CASE WHEN status = 'pending' THEN response_deadline ELSE pickup_deadline END";
            $reservations->reorder()->orderByRaw("($deadline) IS NULL, $deadline, id");
        } else {
            $reservations->latest('id');
        }

        return $reservations;
    }
}
