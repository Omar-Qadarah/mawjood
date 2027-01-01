<?php

namespace App\Actions\Reservation;

use App\Models\InventoryBatch;

final class LockReservationBatches
{
    /** Caller owns the transaction and already holds inventory locks in ID order. */
    public function execute(iterable $items, array $quantities, string $date): array
    {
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

        return $stock;
    }
}
