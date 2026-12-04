<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\MembershipRole;
use App\Http\Controllers\Controller;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\Reservation;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerAttentionController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $reservations = Reservation::query()->whereColumn('pharmacy_id', 'pharmacies.id')->selectRaw('COUNT(*)');

        $pharmacies = $request->user()->pharmacies()
            ->wherePivot('role', MembershipRole::Owner->value)->wherePivot('is_active', true)
            ->select(['pharmacies.id', 'pharmacies.name_en', 'pharmacies.status'])
            ->addSelect([
                'awaiting_response' => (clone $reservations)->awaitingResponse(),
                'upcoming_reservations' => (clone $reservations)->nearingDeadline(),
                'blocked_reservations' => $reservations->blockedByStock(),
                'low_stock_listings' => InventoryItem::query()->whereColumn('pharmacy_id', 'pharmacies.id')
                    ->lowStock(today('Asia/Amman')->toDateString())->selectRaw('COUNT(*)'),
                'expiring_batches' => InventoryBatch::query()->expiringSoon()
                    ->whereHas('inventoryItem', fn (Builder $items) => $items->whereColumn('pharmacy_id', 'pharmacies.id'))
                    ->selectRaw('COUNT(*)'),
            ])
            ->orderByDesc('upcoming_reservations')->orderByDesc('awaiting_response')->orderBy('pharmacies.name_en')->orderBy('pharmacies.id')
            ->get();

        return response()->json(['data' => $pharmacies->map(fn ($pharmacy) => $pharmacy->makeHidden('pivot'))]);
    }
}
