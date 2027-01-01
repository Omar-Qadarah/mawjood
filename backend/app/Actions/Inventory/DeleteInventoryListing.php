<?php

namespace App\Actions\Inventory;

use App\Models\InventoryItem;
use Illuminate\Database\QueryException;

final class DeleteInventoryListing
{
    public function execute(InventoryItem $inventoryItem): void
    {
        try {
            $inventoryItem->delete();
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) !== 1451) {
                throw $exception;
            }

            abort(409, 'This listing has stock or reservation history. You can unlist it instead.');
        }
    }
}
