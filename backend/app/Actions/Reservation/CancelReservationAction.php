<?php

namespace App\Actions\Reservation;

use App\Actions\Prescription\PurgePrescriptionImageAction;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\User;
use App\Support\CustomerCancellation;
use Illuminate\Support\Facades\DB;

class CancelReservationAction
{
    public function __construct(private ReservationStock $stock, private StripeReservationCheckout $stripe) {}

    public function execute(Reservation $reservation, User $actor): Reservation
    {
        return $this->cancel($reservation, $actor, null);
    }

    public function forCustomer(Reservation $reservation, User $customer, string $reason): Reservation
    {
        abort_unless($customer->is_active && $customer->platform_role === PlatformRole::Customer, 403);
        abort_unless((int) $reservation->user_id === (int) $customer->id, 404);

        return $this->cancel($reservation, $customer, $reason);
    }

    private function cancel(Reservation $reservation, User $actor, ?string $customerReason): Reservation
    {
        return DB::transaction(function () use ($reservation, $actor, $customerReason): Reservation {
            $customer = User::query()->lockForUpdate()->findOrFail($reservation->user_id, ['id', 'is_active', 'platform_role']);
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            $previous = $reservation->status;
            abort_unless(in_array($previous, [ReservationStatus::Pending, ReservationStatus::Confirmed], true),
                409, 'Only pending or confirmed reservations can be cancelled.');

            if ($customerReason !== null) {
                abort_unless($customer->is_active && $customer->platform_role === PlatformRole::Customer, 403);
                abort_unless($reservation->customerCancellationWindowOpen(), 409, 'The cancellation window has closed.');
                $payment = $reservation->sandboxPayment()->lockForUpdate()->first();
                abort_if($payment && $this->stripe->blocksCustomerCancellation($payment), 409, CustomerCancellation::CONTACT_PHARMACY);
                abort_unless($reservation->customerCancellationWindowOpen(), 409, 'The cancellation window has closed.');
            }

            $now = now();
            $this->stock->releaseAll($reservation, 'cancelled', $now);
            $reservation->forceFill([
                'status' => ReservationStatus::Cancelled,
                'status_changed_at' => $now,
                'handled_by' => $actor->id,
                'attention_reason' => null,
                'pickup_code_hash' => null,
                'pickup_code_secret' => null,
            ])->save();

            $changes = ['status' => ReservationStatus::Cancelled->value];
            if ($customerReason !== null) {
                $changes['customer_cancellation_reason'] = CustomerCancellation::REASONS[$customerReason];
            }
            DB::table('audit_logs')->insert([
                'actor_id' => $actor->id,
                'action' => 'reservation.cancelled',
                'subject_type' => Reservation::class,
                'subject_id' => $reservation->id,
                'old_values' => json_encode(['status' => $previous->value], JSON_THROW_ON_ERROR),
                'new_values' => json_encode($changes, JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            app(PurgePrescriptionImageAction::class)->afterReservationCloses($reservation);

            return $reservation;
        }, attempts: 3);
    }
}
