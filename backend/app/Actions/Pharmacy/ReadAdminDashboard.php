<?php

namespace App\Actions\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Enums\ReservationStatus;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Queries\Dashboard\AdminDashboardSeries;
use App\Queries\Dashboard\DashboardAmount;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;

final class ReadAdminDashboard
{
    public function __construct(
        private readonly AdminDashboardSeries $chart,
    ) {}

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
        $series = $this->chart->build($from, $to, $registered, $created, $pickedUp);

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
                'service_fee_revenue' => DashboardAmount::format($pickups->fees),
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
                    'service_fee_revenue' => DashboardAmount::format($finished?->fees),
                ]];
            }),
            'review_queue' => (clone $reviews)->with('pharmacy:id,name_ar,name_en')
                ->orderByDesc('submitted_at')->orderByDesc('id')->limit(5)->get(),
        ];
    }
}
