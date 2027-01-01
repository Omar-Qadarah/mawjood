<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Queries\Dashboard\OwnerOverview;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\Reservation;
use App\Support\AmmanDates;
use Illuminate\Validation\ValidationException;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerOverviewController extends Controller
{
    public function __construct(
        private readonly OwnerOverview $overview,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $pharmacyId = $request->integer('pharmacy_id');
        $filters = $request->validate([
            'period' => ['sometimes', 'in:7,14,30,all'],
            'from' => ['required_with:to', 'date_format:Y-m-d', 'prohibited_if:period,all'],
            'to' => ['required_with:from', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $period = (string) ($filters['period'] ?? '7');
        $from = isset($filters['from']) ? AmmanDates::start($filters['from']) : null;
        $to = isset($filters['to']) ? AmmanDates::start($filters['to']) : CarbonImmutable::today(AmmanDates::ZONE);
        if ($from && $from->diffInDays($to) > 365) {
            throw ValidationException::withMessages(['from' => 'Choose a range of at most 366 days.']);
        }

        $dashboard = $request->boolean('dashboard');
        $dashboardPeriod = (string) ($filters['period'] ?? '14');
        if ($ownedIds = $request->attributes->get('owner_pharmacy_ids')) {
            return response()->json(['data' => $ownedIds->map(fn (int $id) => [
                'id' => $id,
                'dashboard' => $this->overview->dashboard($id, $this->overview->trend($id, $dashboardPeriod, $from, $to), $dashboardPeriod),
            ])->values()]);
        }
        $trend = $this->overview->trend($pharmacyId, $dashboard ? $dashboardPeriod : $period, $from, $to);

        return response()->json(['data' => [
            'pending_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)
                ->where('status', ReservationStatus::Pending->value)->count(),
            'awaiting_response' => Reservation::query()->where('pharmacy_id', $pharmacyId)->awaitingResponse()->count(),
            'upcoming_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)->nearingDeadline()->count(),
            'low_stock_listings' => InventoryItem::query()->where('pharmacy_id', $pharmacyId)
                ->lowStock(today('Asia/Amman')->toDateString())->count(),
            'expiring_batches' => InventoryBatch::query()->expiringSoon()
                ->whereHas('inventoryItem', fn (Builder $items) => $items->where('pharmacy_id', $pharmacyId))->count(),
        ], 'trend' => $trend] + ($dashboard ? ['dashboard' => $this->overview->dashboard($pharmacyId, $trend, $dashboardPeriod)] : []));
    }
}
