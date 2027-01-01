<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationDeclineReason;
use App\Enums\ReservationStatus;
use App\Actions\Prescription\PurgePrescriptionImageAction;
use App\Models\Reservation;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class ReviewReservationAction
{
    public function __construct(private ReservationStock $stock) {}

    public function execute(Reservation $reservation, User $admin, ReservationStatus $decision, ?ReservationDeclineReason $reason, ?string $internalNote = null): Reservation
    {
        return DB::transaction(function () use ($reservation, $admin, $decision, $reason, $internalNote): Reservation {
            // Serialize transitions for the same customer with creation and expiry.
            $buyer = User::query()->lockForUpdate()->findOrFail($reservation->user_id, ['id', 'is_active']);
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            if ($decision === ReservationStatus::Confirmed) {
                abort_unless($buyer->is_active && $reservation->pharmacy()->searchable()->sharedLock()->first(['id']),
                    409, 'The customer and pharmacy must both be active.');
            }

            $now = now();
            abort_unless($reservation->status === ReservationStatus::Pending, 409, 'Only pending reservations can be reviewed.');
            abort_if($reservation->response_deadline->lessThanOrEqualTo($now), 409, 'The response deadline has passed.');

            if ($decision === ReservationStatus::Confirmed && $this->stock->restoreEligibleHolds($reservation, $now) === null) {
                $reservation->forceFill(['attention_reason' => Reservation::INSUFFICIENT_ELIGIBLE_STOCK])->save();

                return $reservation;
            }

            $changes = ['status' => $decision, 'status_changed_at' => $now, 'handled_by' => $admin->id, 'attention_reason' => null];
            $audit = ['status' => $decision->value];
            if ($decision === ReservationStatus::Confirmed) {
                $pickupDeadline = $now->copy()->addMinutes(config('reservations.pickup_window_minutes'));
                $changes['pickup_deadline'] = $pickupDeadline;
                $audit['pickup_deadline'] = $pickupDeadline->toISOString();
            } else {
                $changes['decline_reason_code'] = $reason?->value;
                $changes['rejection_reason'] = $internalNote;
                $audit['decline_reason_code'] = $reason?->value;
                $this->stock->releaseAll($reservation, 'rejected', $now);
            }

            $reservation->forceFill($changes)->save();
            DB::table('audit_logs')->insert([
                'actor_id' => $admin->id,
                'action' => 'reservation.'.$decision->value,
                'subject_type' => Reservation::class,
                'subject_id' => $reservation->id,
                'old_values' => json_encode(['status' => ReservationStatus::Pending->value], JSON_THROW_ON_ERROR),
                'new_values' => json_encode($audit, JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            if ($decision === ReservationStatus::Rejected) {
                app(PurgePrescriptionImageAction::class)->afterReservationCloses($reservation);
            }

            return $reservation;
        }, attempts: 3);
    }
}
