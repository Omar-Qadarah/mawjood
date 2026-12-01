<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\AuditLogResource;
use App\Models\AuditLog;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Collection;

class DashboardSummaryController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $totals = Pharmacy::query()
            ->selectRaw('status, COUNT(*) AS total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $today = today();
        [$daily, $dailyByGovernorate] = $this->trends($today);
        [$monthly, $monthlyByGovernorate] = $this->trends($today, monthly: true);

        $reservingCustomers = Reservation::query()
            ->where('reservations.created_at', '<', $today->copy()->addDay())
            ->selectRaw('COUNT(DISTINCT reservations.user_id) AS all_time')
            ->selectRaw('COUNT(DISTINCT CASE WHEN reservations.created_at >= ? THEN reservations.user_id END) AS last_30_days', [$today->copy()->subDays(29)])
            ->selectRaw('COUNT(DISTINCT CASE WHEN reservations.created_at >= ? THEN reservations.user_id END) AS last_7_days', [$today->copy()->subDays(6)]);
        $nationalCustomers = (clone $reservingCustomers)->first();
        $customersByGovernorate = $reservingCustomers->join('pharmacies', 'pharmacies.id', '=', 'reservations.pharmacy_id')
            ->addSelect('pharmacies.governorate')->whereNotNull('pharmacies.governorate')
            ->groupBy('pharmacies.governorate')->get()->keyBy('governorate');

        $trendsByGovernorate = [];
        foreach ($dailyByGovernorate as $governorate => $trends) {
            $trendsByGovernorate[$governorate] = [
                ...$trends,
                'all_time' => $monthlyByGovernorate[$governorate],
                'reserving_customers' => $this->customerPeriodTotals($customersByGovernorate->get($governorate)),
            ];
        }

        return response()->json([
            ...$daily,
            'all_time' => $monthly,
            'reserving_customers' => $this->customerPeriodTotals($nationalCustomers),
            'trends_by_governorate' => $trendsByGovernorate,
            'counts' => [
                'total' => (int) $totals->sum(),
                'pending' => (int) $totals->get(PharmacyStatus::Pending->value, 0),
                'active' => (int) $totals->get(PharmacyStatus::Active->value, 0),
                'suspended' => (int) $totals->get(PharmacyStatus::Suspended->value, 0),
            ],
            'customers_count' => User::where('platform_role', PlatformRole::Customer->value)->count(),
            'completed_reservations_count' => Reservation::where('status', ReservationStatus::Completed->value)->count(),
            'upcoming_reservations_count' => Reservation::query()->nearingDeadline()->count(),
            'owners_count' => Membership::where('role', MembershipRole::Owner->value)
                ->where('is_active', true)->distinct()->count('user_id'),
            'recent_activity' => AuditLogResource::collection(AuditLog::query()
                ->with(['actor:id,name', 'pharmacy:id,name_en'])->where('subject_type', Pharmacy::class)
                ->latest()->orderByDesc('id')->limit(3)->get()),
            'recent_pharmacies' => Pharmacy::query()
                ->latest()
                ->orderByDesc('id')
                ->limit(5)
                ->get(['id', 'name_en', 'status', 'created_at']),
        ]);
    }

    private function trends(CarbonInterface $today, bool $monthly = false): array
    {
        $registrationDate = $monthly ? 'SUBSTR(pharmacies.created_at, 1, 7)' : 'DATE(pharmacies.created_at)';
        $completionDate = $monthly ? 'SUBSTR(reservations.status_changed_at, 1, 7)' : 'DATE(reservations.status_changed_at)';
        $end = $today->copy()->addDay();
        $firstDay = $today->copy()->subDays(29);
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
            $registrations->where('pharmacies.created_at', '>=', $firstDay);
            $completed->where('reservations.status_changed_at', '>=', $firstDay);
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
                    $month->subMonth();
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

    private function customerPeriodTotals(?Reservation $totals): array
    {
        return [
            7 => (int) ($totals?->last_7_days ?? 0),
            30 => (int) ($totals?->last_30_days ?? 0),
            'all' => (int) ($totals?->all_time ?? 0),
        ];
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
