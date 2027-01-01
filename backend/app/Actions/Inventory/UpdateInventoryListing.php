<?php

namespace App\Actions\Inventory;

use App\Http\Requests\Api\V1\Admin\SaveInventoryListingRequest;
use App\Models\InventoryItem;
use Illuminate\Support\Facades\DB;

final class UpdateInventoryListing
{
    public function execute(SaveInventoryListingRequest $request, InventoryItem $inventoryItem): InventoryItem
    {
        $inventoryItem = DB::transaction(function () use ($request, $inventoryItem): InventoryItem {
            $current = InventoryItem::query()->lockForUpdate()->findOrFail($inventoryItem->id);
            if ($request->has('expected_price')) {
                abort_if((float) $current->selling_price !== (float) $request->input('expected_price')
                    || (bool) $current->is_listed !== $request->boolean('expected_listed'),
                    409, 'The inventory listing has changed. Reload before saving.');
            }
            $current->update($request->safe()->only(['selling_price', 'is_listed']));
            return $current;
        });

        return $inventoryItem;
    }
}
