<?php

namespace App\Actions\Reservation;

use App\Enums\BatchAllocationStatus;
use App\Models\Reservation;
use Illuminate\Support\Str;

final class AllocateReservationItems
{
    /** The caller owns the transaction and passes locked batches in expiry order. */
    public function execute(Reservation $reservation, int $pharmacyId, iterable $items, array $quantities, array $stock): void
    {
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
    }
}
