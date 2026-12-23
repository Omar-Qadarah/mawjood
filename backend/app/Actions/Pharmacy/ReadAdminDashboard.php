<?php

namespace App\Actions\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

final class ReadAdminDashboard
{
    public function execute(array $filters, CarbonImmutable $asOf): array
    {
        $governorate = $filters['governorate'] ?? null;
        $today = $asOf->setTimezone(AmmanDates::ZONE)->startOfDay();
        $to = isset($filters['to']) ? AmmanDates::start($filters['to']) : $today;
        $allTime = ($filters['period'] ?? null) === 'all';
        $from = $allTime ? null : (isset($filters['from']) ? AmmanDates::start($filters['from']) : $to->subDays(6));
        $window = ['from' => $from?->toDateString(), 'to' => $to->toDateString()];
        $completed = ReservationStatus::Completed->value;
        $active = PharmacyStatus::Active->value;

        $pharmacies = Pharmacy::query();
        $reservations = Reservation::query();
        $reviews = ReviewRequest::query()->where('status', ReviewRequest::PENDING);
        if ($governorate !== null) {
            $pharmacies->where('governorate', $governorate);
            foreach ([$reservations, $reviews] as $query) {
                $query->whereHas('pharmacy', fn (Builder $pharmacy) => $pharmacy->where('governorate', $governorate));
            }
        }

        $created = AmmanDates::filter(clone $reservations, 'reservations.created_at', $window);
        $pickedUp = AmmanDates::filter((clone $reservations)->where('reservations.status', $completed), 'reservations.status_changed_at', $window);
        $registered = AmmanDates::filter(clone $pharmacies, 'pharmacies.created_at', $window);
        $cohort = (clone $created)->selectRaw('COUNT(*) AS total, COUNT(DISTINCT reservations.user_id) AS customers,
            COUNT(CASE WHEN reservations.status = ? AND reservations.status_changed_at <= ? THEN 1 END) AS completed',
            [$completed, $asOf])->toBase()->first();
        $bookedCount = (int) $cohort->total;
        $bookedCompleted = (int) $cohort->completed;
        $pickups = (clone $pickedUp)->selectRaw('COUNT(*) AS total,
            SUM(CASE WHEN pricing_currency = ? THEN service_fee END) AS fees', ['JOD'])->toBase()->first();
        $series = $this->series($from, $to, $registered, $created, $pickedUp);

        $regionalPharmacies = Pharmacy::query()
            ->selectRaw('governorate, COUNT(*) AS total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) AS active', [$active])
            ->groupBy('governorate')->toBase()->get()->keyBy('governorate');
        $regionalBookings = AmmanDates::filter(Reservation::query(), 'reservations.created_at', $window)
            ->join('pharmacies', 'pharmacies.id', '=', 'reservations.pharmacy_id')
            ->whereNotNull('pharmacies.governorate')
            ->selectRaw('pharmacies.governorate, COUNT(*) AS total')
            ->groupBy('pharmacies.governorate')->toBase()->pluck('total', 'governorate');
        $regionalCompleted = AmmanDates::filter(Reservation::query()->where('reservations.status', $completed),
            'reservations.status_changed_at', $window)
            ->join('pharmacies', 'pharmacies.id', '=', 'reservations.pharmacy_id')
            ->whereNotNull('pharmacies.governorate')
            ->selectRaw('pharmacies.governorate, COUNT(*) AS total, SUM(CASE WHEN reservations.pricing_currency = ? THEN reservations.service_fee END) AS fees', ['JOD'])
            ->groupBy('pharmacies.governorate')->toBase()->get()->keyBy('governorate');

        return [
            'scope' => $window + ['governorate' => $governorate, 'timezone' => AmmanDates::ZONE, 'as_of' => $asOf->toISOString()],
            'metrics' => [
                'pending_review_requests' => (clone $reviews)->count(),
                'active_pharmacies' => ($governorate === null ? (int) $regionalPharmacies->sum('active') : (int) ($regionalPharmacies->get($governorate)?->active ?? 0)),
                'new_pharmacies' => array_sum(array_column($series, 'new_pharmacies')),
                'created_reservations' => $bookedCount,
                'completed_reservations' => (int) $pickups->total,
                'reserving_customers' => (int) $cohort->customers,
                'upcoming_reservations' => (clone $reservations)->nearingDeadline($asOf)->count(),
                'service_fee_revenue' => $this->money($pickups->fees),
            ],
            'series' => $series,
            'series_granularity' => $allTime ? 'month' : 'day',
            'booking_cohort' => ['completed' => $bookedCompleted, 'other' => $bookedCount - $bookedCompleted],
            'regions' => collect(array_keys(config('jordan')))->mapWithKeys(function (string $region) use ($regionalPharmacies, $regionalBookings, $regionalCompleted) {
                $sites = $regionalPharmacies->get($region);
                $finished = $regionalCompleted->get($region);

                return [$region => [
                    'created_reservations' => (int) $regionalBookings->get($region, 0),
                    'has_pharmacies' => (int) ($sites?->total ?? 0) > 0,
                    'active_pharmacies' => (int) ($sites?->active ?? 0),
                    'completed_reservations' => (int) ($finished?->total ?? 0),
                    'service_fee_revenue' => $this->money($finished?->fees),
                ]];
            }),
            'review_queue' => (clone $reviews)->with('pharmacy:id,name_ar,name_en')
                ->orderByDesc('submitted_at')->orderByDesc('id')->limit(5)->get(),
        ];
    }

    private function series(?CarbonImmutable $from, CarbonImmutable $to, Builder $registered, Builder $created, Builder $pickedUp): array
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
                'service_fee_revenue' => $this->money($finished?->fees),
                'sales' => $this->money($finished?->sales),
                'gross_profit' => $finished && $finished->gross_profit === null ? null : $this->money($finished?->gross_profit),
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

    private function money(string|int|float|null $value): string
    {
        if ($value === null) {
            return '0.000';
        }

        // MariaDB's DECIMAL SUM is already exact. Pad its decimal string without a float cast.
        [$whole, $fraction] = array_pad(explode('.', (string) $value, 2), 2, '');

        return $whole.'.'.str_pad(substr($fraction, 0, 3), 3, '0');
    }
}
