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
        $period = $request->validate(['period' => ['sometimes', 'in:7,14,30,all']])['period'] ?? '7';

        $dashboard = $request->boolean('dashboard');
        if ($ownedIds = $request->attributes->get('owner_pharmacy_ids')) {
            return response()->json(['data' => $ownedIds->map(fn (int $id) => [
                'id' => $id,
                'dashboard' => $this->dashboard($id, $this->trend($id, '14')),
            ])->values()]);
        }
        $trend = $this->trend($pharmacyId, $dashboard ? '14' : (string) $period);

        return response()->json(['data' => [
            'pending_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)
                ->where('status', ReservationStatus::Pending->value)->count(),
            'awaiting_response' => Reservation::query()->where('pharmacy_id', $pharmacyId)->awaitingResponse()->count(),
            'upcoming_reservations' => Reservation::query()->where('pharmacy_id', $pharmacyId)->nearingDeadline()->count(),
            'low_stock_listings' => InventoryItem::query()->where('pharmacy_id', $pharmacyId)
                ->lowStock(today('Asia/Amman')->toDateString())->count(),
            'expiring_batches' => InventoryBatch::query()->expiringSoon()
                ->whereHas('inventoryItem', fn (Builder $items) => $items->where('pharmacy_id', $pharmacyId))->count(),
        ], 'trend' => $trend] + ($dashboard ? ['dashboard' => $this->dashboard($pharmacyId, $trend)] : []));
    }


    private function dashboard(int $pharmacyId, array $trend): array
    {
        $today = CarbonImmutable::today('Asia/Amman');
        $end = $today->addDay()->utc();
        $now = now();
        $reservations = Reservation::query()->where('pharmacy_id', $pharmacyId);
        $pickups = (clone $reservations)->where('status', ReservationStatus::Confirmed->value);
        $pickedUp = (clone $reservations)->where('status', ReservationStatus::Completed->value);
        $bookings = (clone $reservations)->where('created_at', '>=', $today->subDays(count($trend) - 1)->utc())
            ->where('created_at', '<', $end)
            ->selectRaw("DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', ?), '%Y-%m-%d') AS bucket, COUNT(*) AS total", [$today->format('P')])
            ->selectRaw('SUM(CASE WHEN attention_reason = ? THEN 1 ELSE 0 END) AS stock', [Reservation::INSUFFICIENT_ELIGIBLE_STOCK])
            ->groupBy('bucket')->get()->keyBy('bucket');

        $queue = (clone $reservations)->where(fn (Builder $open) => $open
            ->where(fn (Builder $pending) => $pending->awaitingResponse())
            ->orWhere(fn (Builder $confirmed) => $confirmed
                ->where('status', ReservationStatus::Confirmed->value)
                ->where('pickup_deadline', '>', $now)))
            ->orderByRaw('CASE WHEN status = ? THEN response_deadline ELSE pickup_deadline END', [ReservationStatus::Pending->value])
            ->limit(5)->with('items.inventoryItem.medicine')->get(['id', 'code', 'status', 'attention_reason', 'response_deadline', 'pickup_deadline'])
            ->map(fn (Reservation $row) => [
                'id' => $row->id,
                'code' => $row->code,
                'status' => $row->status->value,
                'stock_blocked' => $row->attention_reason === Reservation::INSUFFICIENT_ELIGIBLE_STOCK,
                'medicine' => [
                    'ar' => $row->items->first()?->inventoryItem?->medicine?->name_ar,
                    'en' => $row->items->first()?->inventoryItem?->medicine?->name_en ?? $row->items->first()?->medicine_name_snapshot,
                ],
                'deadline' => ($row->status === ReservationStatus::Pending ? $row->response_deadline : $row->pickup_deadline)->toISOString(),
            ])->all();

        return [
            'counts' => [
                'pending' => (clone $reservations)->awaitingResponse()->count(),
                'pickups' => $pickups->where('pickup_deadline', '>', $now)->where('pickup_deadline', '<', $end)->count(),
                'pickedUp' => (clone $pickedUp)->count(),
                'stock' => (clone $reservations)->blockedByStock()->count(),
                'bookings' => $reservations->count(),
            ],
            'series' => array_map(fn (array $point) => [
                'date' => $point['date'],
                'bookings' => (int) (($bookings[$point['date']] ?? null)?->total ?? 0),
                'pickups' => $point['completed_reservations'],
                'sales' => $point['sales'],
                'profits' => $point['gross_profit'],
                'stock' => (int) (($bookings[$point['date']] ?? null)?->stock ?? 0),
                'excluded' => $point['excluded_from_profit'],
            ], $trend),
            'queue' => $queue,
        ];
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
            ->withSalesTotals()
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
