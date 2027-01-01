<?php

namespace App\Queries\Dashboard;

use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

final class AdminTrends
{
    public function trends(CarbonImmutable $today, bool $monthly = false): array
    {
        $end = $today->addDay()->utc();
        $firstDay = $today->subDays(29);
        $start = $monthly ? CarbonImmutable::parse('1900-01-01', 'UTC') : $firstDay;
        $driver = Pharmacy::query()->getConnection()->getDriverName();
        $registrationDate = AmmanDates::bucket('pharmacies.created_at', $monthly, $start, $end, $driver);
        $completionDate = AmmanDates::bucket('reservations.status_changed_at', $monthly, $start, $end, $driver);
        $registrations = Pharmacy::query()
            ->where('pharmacies.created_at', '<', $end)
            ->selectRaw("$registrationDate AS period, COUNT(*) AS total")
            ->groupByRaw($registrationDate);
        $completed = Reservation::query()
            ->where('reservations.status', ReservationStatus::Completed->value)
            ->where('reservations.status_changed_at', '<', $end)
            ->selectRaw("$completionDate AS period, COUNT(*) AS total, SUM(CASE WHEN pricing_currency = ? THEN service_fee END) AS fees", ['JOD'])
            ->groupByRaw($completionDate);

        if (! $monthly) {
            $registrations->where('pharmacies.created_at', '>=', $firstDay->utc());
            $completed->where('reservations.status_changed_at', '>=', $firstDay->utc());
        }

        $nationalRegistrations = (clone $registrations)->get()->keyBy('period');
        $nationalCompleted = (clone $completed)->get()->keyBy('period');
        $registrationsByGovernorate = $registrations->addSelect('governorate')
            ->whereNotNull('governorate')->groupBy('governorate')->get()->groupBy('governorate');
        $completedByGovernorate = $completed->join('pharmacies', 'pharmacies.id', '=', 'reservations.pharmacy_id')
            ->addSelect('pharmacies.governorate')->whereNotNull('pharmacies.governorate')
            ->groupBy('pharmacies.governorate')->get()->groupBy('governorate');

        $dates = [];
        if ($monthly) {
            $firstMonth = $nationalRegistrations->keys()->merge($nationalCompleted->keys())->min();
            if ($firstMonth !== null) {
                $month = $today->copy()->startOfMonth();
                while ($month->format('Y-m') >= $firstMonth) {
                    $dates[] = $month->toDateString();
                    $month = $month->subMonth();
                }
                $dates = array_reverse($dates);
            }
        } else {
            $dates = array_map(fn (int $offset) => $firstDay->copy()->addDays($offset)->toDateString(), range(0, 29));
        }

        $byGovernorate = [];
        foreach (array_keys(config('jordan')) as $governorate) {
            $byGovernorate[$governorate] = $this->trendSeries(
                $dates,
                $registrationsByGovernorate->get($governorate, collect())->keyBy('period'),
                $completedByGovernorate->get($governorate, collect())->keyBy('period'),
                $monthly,
            );
        }

        return [$this->trendSeries($dates, $nationalRegistrations, $nationalCompleted, $monthly), $byGovernorate];
    }

    private function trendSeries(array $dates, Collection $registrations, Collection $completed, bool $monthly): array
    {
        $series = ['registrations' => [], 'completed_reservations' => [], 'service_fee_revenue' => []];
        foreach ($dates as $date) {
            $period = $monthly ? substr($date, 0, 7) : $date;
            $registered = $registrations->get($period);
            $finished = $completed->get($period);
            $series['registrations'][] = ['date' => $date, 'total' => (int) ($registered?->total ?? 0)];
            $series['completed_reservations'][] = ['date' => $date, 'total' => (int) ($finished?->total ?? 0)];
            $series['service_fee_revenue'][] = ['date' => $date, 'total' => (string) ($finished?->fees ?? '0.000')];
        }

        return $series;
    }
}
