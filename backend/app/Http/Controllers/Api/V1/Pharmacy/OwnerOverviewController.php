<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\Reservation;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerOverviewController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $pharmacyId = $request->integer('pharmacy_id');

        return response()->json(['data' => [
            'pending_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)
                ->where('status', ReservationStatus::Pending->value)->count(),
            'low_stock_listings' => InventoryItem::query()->where('pharmacy_id', $pharmacyId)
                ->lowStock(today('Asia/Amman')->toDateString())->count(),
            'expiring_batches' => InventoryBatch::query()->expiringSoon()
                ->whereHas('inventoryItem', fn (Builder $items) => $items->where('pharmacy_id', $pharmacyId))->count(),
        ]]);
    }
}
