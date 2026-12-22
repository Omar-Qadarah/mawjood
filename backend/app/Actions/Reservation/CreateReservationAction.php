<?php

namespace App\Actions\Reservation;

use App\Enums\BatchAllocationStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\Pharmacy;
use App\Models\Prescription;
use App\Models\Reservation;
use App\Models\User;
use App\Support\ReservationPricing;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CreateReservationAction
{
    public function execute(User $user, array $data): Reservation
    {
        $pharmacyId = (int) $data['pharmacy_id'];
        $prescriptionId = isset($data['prescription_id']) ? (int) $data['prescription_id'] : null;
        $note = $data['customer_note'] ?? null;
        $continuedFromId = isset($data['continued_from_reservation_id']) ? (int) $data['continued_from_reservation_id'] : null;
        $remainingItems = array_map(fn (array $line) => [
            'name' => $line['name'], 'strength' => $line['strength'] ?? '', 'quantity' => (int) $line['quantity'],
        ], $data['remaining_items'] ?? []);
        $quantities = collect($data['items'])
            ->mapWithKeys(fn (array $line) => [(int) $line['inventory_item_id'] => (int) $line['quantity']])
            ->sortKeys(SORT_NUMERIC)->all();

        return DB::transaction(function () use ($user, $data, $pharmacyId, $prescriptionId, $note, $quantities, $continuedFromId, $remainingItems): Reservation {
            // Serialize retry and active-reservation checks for this customer.
            $customer = User::query()->lockForUpdate()->findOrFail($user->id);
            abort_unless($customer->is_active && $customer->platform_role === PlatformRole::Customer, 403);

            $customerReservations = Reservation::query()->where('user_id', $customer->id);
            $prior = (clone $customerReservations)->where('idempotency_key', $data['idempotency_key'])->first();
            if ($prior !== null) {
                $prior->load('items');
                $previousQuantities = $prior->items->pluck('quantity', 'inventory_item_id')->sortKeys(SORT_NUMERIC)->all();
                abort_unless(
                    (int) $prior->pharmacy_id === $pharmacyId
                        && ($continuedFromId !== null && $prescriptionId === null || $prior->prescription_id === $prescriptionId)
                        && $prior->customer_note === $note && $previousQuantities === $quantities
                        && $prior->continued_from_reservation_id === $continuedFromId
                        && ($prior->prescription_remainder['items'] ?? []) === $remainingItems,
                    409,
                    'This idempotency key was already used for a different reservation.',
                );

                return $prior;
            }

            $usedPharmacyIds = [];
            $accountedFailedIds = [];
            $reuseId = null;
            if ($continuedFromId !== null) {
                $previous = (clone $customerReservations)->lockForUpdate()->findOrFail($continuedFromId);
                $history = app(PrescriptionReservationHistory::class);
                $chain = $history->ancestors($previous);
                $remaining = $history->remaining($chain);
                $reuseId = $history->reusablePickupDocuments($chain)?->id;
                abort_if($previous->prescriptionContinuation()->exists() || empty($remaining['items']),
                    409, 'This prescription search is no longer available to resume.');
                abort_if(($data['continuation_version'] ?? null) !== $remaining['version'],
                    409, 'The remaining medicines changed. Refresh the search before continuing.');
                $usedPharmacyIds = $remaining['exclude_pharmacy_ids'];
                $accountedFailedIds = $remaining['accounted_failed_ids'];
                abort_if(in_array($pharmacyId, $usedPharmacyIds, true), 409, 'Choose another pharmacy for the remaining medicines.');
            }

            $now = now();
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

            if (! Pharmacy::query()->searchable()->sharedLock()->find($pharmacyId, ['id'])) {
                throw ValidationException::withMessages(['pharmacy_id' => 'Choose an active pharmacy.']);
            }

            $prescriptionId ??= $reuseId;
            $prescription = $prescriptionId === null ? null : Prescription::query()->where('user_id', $customer->id)
                ->whereNull('image_deleted_at')->lockForUpdate()->find($prescriptionId);
            if ($prescriptionId !== null && $prescription === null) {
                throw ValidationException::withMessages(['prescription_id' => 'Choose one of your prescriptions.']);
            }

            // Lock all listings by ID before reading or locking any of their batches.
            $items = InventoryItem::query()->with('medicine')
                ->where('pharmacy_id', $pharmacyId)->where('is_listed', true)
                ->whereKey(array_keys($quantities))->orderBy('id')->lockForUpdate()->get();
            if ($items->count() !== count($quantities)) {
                throw ValidationException::withMessages(['items' => 'Each item must be listed at the selected pharmacy.']);
            }

            $requiresDocuments = $items->contains(fn (InventoryItem $item) => $item->medicine->dispensing_class === 'prescription');
            if ($requiresDocuments && ! $prescription?->hasPickupDocuments()) {
                throw ValidationException::withMessages(['prescription_id' => 'Upload the pickup person’s ID and the prescription before reserving.']);
            }
            if ($prescription?->picker_id_path !== null) {
                $prescription->update(['delete_after' => now()]);
            }

            $pricing = ReservationPricing::quote($items, $quantities);
            if (isset($data['expected_total']) && ($data['expected_total'] !== $pricing['total'] || $data['expected_currency'] !== $pricing['currency'])) {
                throw new ReservationConflict('reservation_total_changed', 'The total has changed. Review the updated price before confirming.');
            }

            $date = $now->copy()->setTimezone('Asia/Amman')->toDateString();
            $stock = [];
            foreach ($items as $item) {
                $batches = $item->batches()->eligibleOn($date)->whereColumn('quantity_on_hand', '>', 'quantity_held')
                    ->orderBy('id')->lockForUpdate()->get();
                $available = $batches->sum(fn (InventoryBatch $batch) => $batch->quantity_on_hand - $batch->quantity_held);
                if ($available < $quantities[$item->id]) {
                    throw new ReservationConflict('reservation_stock_changed', 'Insufficient available stock for '.$item->medicine->name_en.'.');
                }
                $stock[$item->id] = $batches->sortBy([['expiry_date', 'asc'], ['id', 'asc']]);
            }

            $reservation = $this->createWithUniqueCode([
                'user_id' => $customer->id,
                'pharmacy_id' => $pharmacyId,
                'prescription_id' => $prescriptionId,
                'pickup_documents_required' => $requiresDocuments,
                'continued_from_reservation_id' => $continuedFromId,
                'prescription_remainder' => $remainingItems === [] && $continuedFromId === null ? null : [
                    'items' => $remainingItems,
                    'accounted_failed_ids' => $accountedFailedIds,
                    'exclude_pharmacy_ids' => [...$usedPharmacyIds, $pharmacyId],
                ],
                'status' => ReservationStatus::Pending,
                'status_changed_at' => $now,
                'response_deadline' => $now->copy()->addMinutes(30),
                'idempotency_key' => $data['idempotency_key'],
                'customer_note' => $note,
                'subtotal' => $pricing['subtotal'],
                'service_fee' => $pricing['service_fee'],
                'pricing_currency' => $pricing['currency'],
            ]);

            foreach ($items as $item) {
                $remaining = $quantities[$item->id];
                $medicine = $item->medicine;
                $line = $reservation->items()->create([
                    'pharmacy_id' => $pharmacyId,
                    'inventory_item_id' => $item->id,
                    'medicine_name_snapshot' => Str::substr(implode(' · ', [
                        $medicine->name_en, $medicine->strength_text, $medicine->dosage_form,
                        $medicine->pack_size.' '.$medicine->pack_unit,
                    ]), 0, 255),
                    'quantity' => $remaining,
                    'unit_price' => $item->selling_price,
                ]);

                foreach ($stock[$item->id] as $batch) {
                    $held = min($remaining, $batch->quantity_on_hand - $batch->quantity_held);
                    $batch->increment('quantity_held', $held);
                    $line->allocations()->create([
                        'inventory_item_id' => $item->id,
                        'batch_id' => $batch->id,
                        'quantity' => $held,
                        'status' => BatchAllocationStatus::Held,
                    ]);
                    $remaining -= $held;
                    if ($remaining === 0) {
                        break;
                    }
                }
            }

            DB::table('audit_logs')->insert([
                'actor_id' => $customer->id,
                'action' => 'reservation.created',
                'subject_type' => Reservation::class,
                'subject_id' => $reservation->id,
                'new_values' => json_encode(['status' => ReservationStatus::Pending->value], JSON_THROW_ON_ERROR),
                'created_at' => $now,
            ]);

            return $reservation->load('items');
        }, attempts: 3);
    }

    private function createWithUniqueCode(array $attributes): Reservation
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                return Reservation::create(['code' => Str::upper(Str::random(10))] + $attributes);
            } catch (UniqueConstraintViolationException $exception) {
                if ($attempt === 3) {
                    throw $exception;
                }
            }
        }
    }
}
