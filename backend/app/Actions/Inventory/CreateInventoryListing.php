<?php

namespace App\Actions\Inventory;

use App\Http\Requests\Api\V1\Admin\SaveInventoryListingRequest;
use App\Models\InventoryItem;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class CreateInventoryListing
{
    public function __construct(private readonly RecordStockMovementAction $movement) {}

    public function execute(SaveInventoryListingRequest $request): InventoryItem
    {
        try {
            $item = DB::transaction(function () use ($request): InventoryItem {
                $item = InventoryItem::create($request->safe()->only(['pharmacy_id', 'medicine_id', 'selling_price', 'is_listed']));
                if ($request->validated('first_batch')) {
                    $this->movement->execute($item, $request->user()->id, $request->validated('first_batch'));
                }

                return $item;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException) {
            abort(409, 'This pharmacy already has a listing for that medicine.');
        }

        return $item;
    }
}
