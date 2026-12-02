<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\InventoryBatch;
use App\Models\InventoryItem;
use App\Models\Reservation;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OwnerOverviewController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $pharmacyId = $request->integer('pharmacy_id');
        $period = $request->validate(['period' => ['sometimes', 'in:7,30,all']])['period'] ?? '7';

        return response()->json(['data' => [
            'pending_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)
                ->where('status', ReservationStatus::Pending->value)->count(),
            'awaiting_response' => Reservation::query()->where('pharmacy_id', $pharmacyId)->awaitingResponse()->count(),
            'upcoming_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)->nearingDeadline()->count(),
            'low_stock_listings' => InventoryItem::query()->where('pharmacy_id', $pharmacyId)
                ->lowStock(today('Asia/Amman')->toDateString())->count(),
            'expiring_batches' => InventoryBatch::query()->expiringSoon()
                ->whereHas('inventoryItem', fn (Builder $items) => $items->where('pharmacy_id', $pharmacyId))->count(),
        ], 'trend' => $this->trend($pharmacyId, (string) $period)]);
    }

    private function trend(int $pharmacyId, string $period): array
    {
        $today = CarbonImmutable::today('Asia/Amman');
        $monthly = $period === 'all';
        $format = $monthly ? 'Y-m' : 'Y-m-d';
        $dateFormat = $monthly ? '%Y-%m' : '%Y-%m-%d';
        $firstDay = $monthly ? null : $today->subDays((int) $period - 1);
        $rows = Reservation::query()->where('pharmacy_id', $pharmacyId)
            ->where('status', ReservationStatus::Completed->value)
            ->where('status_changed_at', '<', $today->addDay()->utc())
            ->when($firstDay, fn (Builder $query) => $query->where('status_changed_at', '>=', $firstDay->utc()))
            ->selectRaw("DATE_FORMAT(CONVERT_TZ(status_changed_at, '+00:00', ?), ?) AS bucket, COUNT(*) AS total", [$today->format('P'), $dateFormat])
            ->selectRaw('SUM(CASE WHEN pricing_currency = ? THEN subtotal END) AS sales', ['JOD'])
            ->selectRaw('SUM(CASE WHEN pricing_currency = ? THEN subtotal - cost_of_goods END) AS gross_profit', ['JOD'])
            ->selectRaw('COUNT(*) - COUNT(CASE WHEN pricing_currency = ? AND subtotal IS NOT NULL AND cost_of_goods IS NOT NULL THEN 1 END) AS excluded', ['JOD'])
            ->groupBy('bucket')->get()->keyBy('bucket');

        $end = $monthly ? $today->startOfMonth() : $today;
        $first = $firstDay;
        if ($monthly) {
            $firstMonth = $rows->keys()->min();
            $first = $firstMonth ? CarbonImmutable::parse($firstMonth.'-01', 'Asia/Amman') : $end;
        }

        $series = [];
        for ($date = $first; $date <= $end; $date = $monthly ? $date->addMonth() : $date->addDay()) {
            $row = $rows->get($date->format($format));
            $series[] = [
                'date' => $date->toDateString(),
                'completed_reservations' => (int) ($row?->total ?? 0),
                'sales' => (string) ($row?->sales ?? '0.000'),
                'gross_profit' => $row === null ? '0.000' : $row->gross_profit,
                'excluded_from_profit' => (int) ($row?->excluded ?? 0),
            ];
        }

        return $series;
    }
}
