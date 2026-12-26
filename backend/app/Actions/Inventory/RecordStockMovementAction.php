<?php

namespace App\Actions\Inventory;

use App\Enums\InventoryBatchStatus;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\InventoryMovement;
use Brick\Math\BigDecimal;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RecordStockMovementAction
{
    public function execute(InventoryItem $item, int $actorId, array $data, ?int $batchId = null): InventoryMovement
    {
        return DB::transaction(function () use ($item, $actorId, $data, $batchId): InventoryMovement {
            $item = InventoryItem::query()->lockForUpdate()->findOrFail($item->id);
            $type = $batchId === null ? 'receipt' : ($data['type'] ?? 'adjustment');
            $quantity = (int) $data['quantity'];
            $reason = $data['reason'] ?? null;
            $unitCost = isset($data['purchase_unit_cost']) ? (string) BigDecimal::of($data['purchase_unit_cost'])->toScale(3) : null;
            $reference = isset($data['request_key']) ? 'admin-stock:'.strtolower($data['request_key']) : null;

            if ($reference !== null) {
                $previous = $item->movements()->with('batch')->where('reference', $reference)->first();
                if ($previous !== null) {
                    $sameBatch = $batchId === null
                        ? $previous->batch->batch_no === $data['batch_no'] && $previous->batch->expiry_date->toDateString() === $data['expiry_date']
                            && $previous->batch->purchase_unit_cost === $unitCost
                        : (int) $previous->batch_id === $batchId;

                    abort_unless(
                        $sameBatch && $previous->type === $type && $previous->quantity === $quantity
                            && $previous->reason === $reason && (int) $previous->created_by === $actorId,
                        409,
                        'This request key was already used for a different stock movement.',
                    );

                    return $previous;
                }
            }

            $batch = $batchId === null
                ? $this->receiptBatch($item, $data, $unitCost)
                : $item->batches()->lockForUpdate()->findOrFail($batchId);

            // Replay a completed request before comparing its original count.
            if (isset($data['expected_on_hand']) && (int) $data['expected_on_hand'] !== (int) $batch->quantity_on_hand) {
                abort(409, 'The batch balance changed. Reload the inventory before editing this batch.');
            }

            $balance = $batch->quantity_on_hand + $quantity;
            if ($balance < $batch->quantity_held) {
                throw ValidationException::withMessages([
                    'quantity' => 'The new stock balance cannot be lower than the quantity already held.',
                ]);
            }
            if ($balance > 4294967295) {
                throw ValidationException::withMessages(['quantity' => 'The resulting stock balance exceeds the batch limit.']);
            }

            $batch->quantity_on_hand = $balance;
            $batch->save();

            return $batch->movements()->create([
                'type' => $type,
                'quantity' => $quantity,
                'reason' => $reason,
                'reference' => $reference,
                'created_by' => $actorId,
            ])->setRelation('batch', $batch);
        }, attempts: 3);
    }

    private function receiptBatch(InventoryItem $item, array $data, ?string $unitCost): InventoryBatch
    {
        if ($data['expiry_date'] < today('Asia/Amman')->toDateString()) {
            throw ValidationException::withMessages(['expiry_date' => 'An expired batch cannot receive stock.']);
        }

        $currency = $unitCost === null ? null : strtoupper($item->medicine->currency);
        $matches = $item->batches()->where('batch_no', $data['batch_no'])->orderBy('id')->lockForUpdate()->get();
        if ($matches->contains(fn (InventoryBatch $batch) => $batch->expiry_date->toDateString() !== $data['expiry_date'])) {
            throw ValidationException::withMessages(['expiry_date' => 'Use the expiry date recorded for this batch number.']);
        }

        $batch = $matches->first(fn (InventoryBatch $batch) => $batch->purchase_unit_cost === $unitCost && $batch->purchase_currency === $currency);
        if ($batch !== null) {
            return $batch;
        }

        // Separate cost layers keep an older receipt's cost from changing when the same lot is received again.
        $restricted = $matches->first(fn (InventoryBatch $batch) => $batch->status !== InventoryBatchStatus::Active);

        return $item->batches()->make([
            'batch_no' => $data['batch_no'],
            'expiry_date' => $data['expiry_date'],
            'quantity_on_hand' => 0,
            'quantity_held' => 0,
            'status' => $restricted?->status ?? InventoryBatchStatus::Active,
            'purchase_unit_cost' => $unitCost,
            'purchase_currency' => $currency,
        ]);
    }
}
