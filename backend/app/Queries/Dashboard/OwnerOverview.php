<?php

namespace App\Queries\Dashboard;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

final class OwnerOverview
{
    public function dashboard(int $pharmacyId, array $trend, string $period): array
    {
        $start = AmmanDates::start($trend[0]['date']);
        $end = AmmanDates::start($trend[array_key_last($trend)]['date']);
        $end = ($period === 'all' ? CarbonImmutable::today(AmmanDates::ZONE)->addDay() : $end->addDay())->utc();
        $now = now();
        $tomorrow = CarbonImmutable::instance($now)->setTimezone(AmmanDates::ZONE)->startOfDay()->addDay()->utc();
        $reservations = Reservation::query()->where('pharmacy_id', $pharmacyId);
        $pickups = (clone $reservations)->where('status', ReservationStatus::Confirmed->value);
        $pickedUp = (clone $reservations)->where('status', ReservationStatus::Completed->value);
        $bucket = AmmanDates::bucket('created_at', $period === 'all', $start, $end, $reservations->getConnection()->getDriverName());
        $bookings = (clone $reservations)->where('created_at', '>=', $start->utc())
            ->where('created_at', '<', $end)
            ->selectRaw("$bucket AS bucket, COUNT(*) AS total")
            ->selectRaw('SUM(CASE WHEN attention_reason = ? THEN 1 ELSE 0 END) AS stock', [Reservation::INSUFFICIENT_ELIGIBLE_STOCK])
            ->groupBy('bucket')->get()->keyBy(fn ($row) => $period === 'all' ? $row->bucket.'-01' : $row->bucket);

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
                'pickups' => $pickups->where('pickup_deadline', '>', $now)->where('pickup_deadline', '<', $tomorrow)->count(),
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

    public function trend(int $pharmacyId, string $period, ?CarbonImmutable $from, CarbonImmutable $today): array
    {
        $monthly = $period === 'all';
        $format = $monthly ? 'Y-m' : 'Y-m-d';
        $firstDay = $monthly ? null : ($from ?? $today->subDays((int) $period - 1));
        $bucket = AmmanDates::bucket('status_changed_at', $monthly, $firstDay ?? AmmanDates::start('1900-01-01'), $today->addDay(), (new Reservation)->getConnection()->getDriverName());
        $rows = Reservation::query()->where('pharmacy_id', $pharmacyId)
            ->where('status', ReservationStatus::Completed->value)
            ->where('status_changed_at', '<', $today->addDay()->utc())
            ->when($firstDay, fn (Builder $query) => $query->where('status_changed_at', '>=', $firstDay->utc()))
            ->selectRaw("$bucket AS bucket, COUNT(*) AS total")
            ->withSalesTotals()
            ->groupBy('bucket')->get()->keyBy('bucket');

        $end = $monthly ? $today->startOfMonth() : $today;
        $first = $firstDay;
        if ($monthly) {
            $earliest = Reservation::query()->where('pharmacy_id', $pharmacyId)->min('created_at');
            $firstMonth = $rows->keys()->min();
            if ($earliest) {
                $createdMonth = CarbonImmutable::parse($earliest, 'UTC')->setTimezone('Asia/Amman')->format('Y-m');
                $firstMonth = min($createdMonth, $firstMonth ?? $end->format('Y-m'));
            }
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
