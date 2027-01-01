<?php

namespace App\Queries\Dashboard;

use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

final class AdminDashboardSeries
{
    public function build(?CarbonImmutable $from, CarbonImmutable $to, Builder $registered, Builder $created, Builder $pickedUp): array
    {
        $monthly = $from === null;
        $bucketStart = $from ?? CarbonImmutable::parse('1900-01-01', 'UTC');
        $groups = fn ($query, $column, $fee = false) => $this->group($query, $column, $bucketStart, $to->addDay(), $monthly, $fee);
        $new = $groups($registered, 'pharmacies.created_at');
        $bookings = $groups($created, 'reservations.created_at');
        $completed = $groups($pickedUp, 'reservations.status_changed_at', true);
        $series = [];

        $firstMonth = $monthly ? $new->keys()->merge($bookings->keys())->merge($completed->keys())->min() : null;
        $first = $from ?? ($firstMonth ? AmmanDates::start($firstMonth.'-01') : $to->startOfMonth());
        for ($day = $first; $day <= $to; $day = $monthly ? $day->addMonth() : $day->addDay()) {
            $key = $monthly ? $day->format('Y-m') : $day->toDateString();
            $finished = $completed->get($key);
            $series[] = [
                'date' => $day->toDateString(),
                'new_pharmacies' => (int) ($new->get($key)?->total ?? 0),
                'created_reservations' => (int) ($bookings->get($key)?->total ?? 0),
                'completed_reservations' => (int) ($finished?->total ?? 0),
                'service_fee_revenue' => DashboardAmount::format($finished?->fees),
                'sales' => DashboardAmount::format($finished?->sales),
                'gross_profit' => $finished && $finished->gross_profit === null ? null : DashboardAmount::format($finished?->gross_profit),
                'excluded_from_profit' => (int) ($finished?->excluded ?? 0),
            ];
        }

        return $series;
    }

    private function group(Builder $query, string $column, CarbonImmutable $from, CarbonImmutable $until, bool $monthly, bool $fee): Collection
    {
        $bucket = AmmanDates::bucket($column, $monthly, $from, $until, $query->getConnection()->getDriverName());
        $result = (clone $query)->selectRaw("$bucket AS day_key, COUNT(*) AS total");
        if ($fee) {
            $result->withSalesTotals()->selectRaw('SUM(CASE WHEN pricing_currency = ? THEN service_fee END) AS fees', ['JOD']);
        }

        return $result->groupBy('day_key')->toBase()->get()->keyBy('day_key');
    }
}
