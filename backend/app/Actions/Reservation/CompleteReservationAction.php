<?php

namespace App\Actions\Reservation;

use App\Enums\BatchAllocationStatus;
use App\Enums\ReservationStatus;
use App\Actions\Prescription\PurgePrescriptionImageAction;
use App\Models\BatchAllocation;
use App\Models\Reservation;
use App\Models\User;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;

class CompleteReservationAction
{
    public function __construct(private ReservationStock $stock) {}

    public function execute(Reservation $reservation, User $admin, string $code, bool $originalsVerified = false): Reservation
    {
        $result = DB::transaction(function () use ($reservation, $admin, $code, $originalsVerified): Reservation|string {
            $buyer = User::query()->lockForUpdate()->findOrFail($reservation->user_id, ['id', 'is_active']);
            $reservation = Reservation::query()->lockForUpdate()->findOrFail($reservation->id);
            abort_unless($buyer->is_active && $reservation->pharmacy()->searchable()->sharedLock()->first(['id']),
                409, 'The customer and pharmacy must both be active.');
            $now = now();
            abort_unless($reservation->status === ReservationStatus::Confirmed && $reservation->pickup_deadline?->greaterThan($now),
                409, 'Only a confirmed reservation within its pickup window can be completed.');
            $payment = $reservation->sandboxPayment()->lockForUpdate()->first();
            abort_if($payment?->refundBlocksPickup(), 409, 'Pickup is unavailable because of a card refund.');
            abort_if($reservation->pickup_payment_method === 'card' && ! $payment?->paid_at,
                409, 'The card payment must be confirmed before completing pickup.');
            $requiresDocuments = $reservation->requiresPickupDocuments();
            abort_if($requiresDocuments && ! $reservation->hasPickupDocuments(), 409,
                'The customer must upload the pickup person’s ID and prescription first.');
            abort_if($requiresDocuments && ! $originalsVerified, 422,
                'Verify the original pickup person’s ID and prescription before completing pickup.');
            abort_if($reservation->pickup_code_hash === null, 409, 'The customer must request their pickup code first.');
            abort_if($reservation->pickupCodeLocked(), 429, 'The pickup code attempt limit has been reached.');
            if (! hash_equals($reservation->pickup_code_hash, $reservation->hashPickupCode($code))) {
                $reservation->increment('pickup_attempts');

                return 'The pickup code is incorrect.';
            }

            if (! $this->stock->restoreEligibleHolds($reservation, $now)) {
                $reservation->forceFill(['attention_reason' => Reservation::INSUFFICIENT_ELIGIBLE_STOCK])->save();

                return 'There is not enough eligible stock to complete this reservation.';
            }

            $held = $this->stock->heldAllocations($reservation);
            $batches = $this->stock->lockBatches(
                $held->pluck('inventory_item_id')->unique()->all(),
                $held->pluck('batch_id')->unique()->all(),
            );
            abort_unless($reservation->pickup_deadline->isFuture(), 409, 'The pickup deadline has passed.');
            $costOfGoods = $held->isNotEmpty() && $reservation->pricing_currency !== null ? BigDecimal::zero() : null;
            foreach ($held->groupBy('batch_id') as $batchId => $allocations) {
                $batch = $batches[$batchId];
                $quantity = $allocations->sum('quantity');
                if ($batch->purchase_unit_cost === null || $batch->purchase_currency !== $reservation->pricing_currency) {
                    $costOfGoods = null;
                } else {
                    $costOfGoods = $costOfGoods?->plus(BigDecimal::of($batch->purchase_unit_cost)->multipliedBy($quantity));
                }
                $batch->update([
                    'quantity_on_hand' => $batch->quantity_on_hand - $quantity,
                    'quantity_held' => $batch->quantity_held - $quantity,
                ]);
                $batch->movements()->create([
                    'type' => 'dispense',
                    'quantity' => -$quantity,
                    'reservation_id' => $reservation->id,
                    'created_by' => $admin->id,
                ]);
            }

            BatchAllocation::query()->whereKey($held->modelKeys())->update(['status' => BatchAllocationStatus::Fulfilled->value]);
            $reservation->forceFill([
                'status' => ReservationStatus::Completed,
                'pickup_payment_method' => $reservation->sandboxPayment?->paid_at ? 'card' : 'cash',
                'status_changed_at' => now(),
                'handled_by' => $admin->id,
                'cost_of_goods' => $costOfGoods === null ? null : (string) $costOfGoods->toScale(3),
                'attention_reason' => null,
                'pickup_code_hash' => null,
                'pickup_code_secret' => null,
            ])->save();

            DB::table('audit_logs')->insert([
                'actor_id' => $admin->id,
                'action' => 'reservation.completed',
                'subject_type' => Reservation::class,
                'subject_id' => $reservation->id,
                'old_values' => json_encode(['status' => ReservationStatus::Confirmed->value], JSON_THROW_ON_ERROR),
                'new_values' => json_encode(['status' => ReservationStatus::Completed->value]
                    + ($requiresDocuments ? ['original_pickup_documents_verified' => true] : []), JSON_THROW_ON_ERROR),
                'created_at' => $reservation->status_changed_at,
            ]);

            app(PurgePrescriptionImageAction::class)->afterReservationCloses($reservation);

            return $reservation;
        }, attempts: 3);

        if (is_string($result)) {
            abort(409, $result);
        }

        return $result;
    }
}
