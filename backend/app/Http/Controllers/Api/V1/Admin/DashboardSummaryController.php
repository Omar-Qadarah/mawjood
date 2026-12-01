<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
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
        $firstDay = $today->copy()->subDays(29);
        $registrations = Pharmacy::query()->where('created_at', '>=', $firstDay)
            ->where('created_at', '<', $today->copy()->addDay())
            ->selectRaw('DATE(created_at) AS day, COUNT(*) AS total')
            ->groupByRaw('DATE(created_at)');

        $fees = Reservation::query()
            ->where('reservations.status', ReservationStatus::Completed->value)
            ->where('pricing_currency', 'JOD')
            ->where('status_changed_at', '>=', $firstDay)
            ->where('status_changed_at', '<', $today->copy()->addDay())
            ->selectRaw('DATE(status_changed_at) AS day, SUM(service_fee) AS total')
            ->groupByRaw('DATE(status_changed_at)');

        $dailyRegistrations = (clone $registrations)->pluck('total', 'day');
        $dailyFees = (clone $fees)->pluck('total', 'day');
        $registrationsByGovernorate = $registrations->addSelect('governorate')
            ->whereNotNull('governorate')->groupBy('governorate')->get()->groupBy('governorate');
        $feesByGovernorate = $fees->join('pharmacies', 'pharmacies.id', '=', 'reservations.pharmacy_id')
            ->addSelect('pharmacies.governorate')->whereNotNull('pharmacies.governorate')
            ->groupBy('pharmacies.governorate')->get()->groupBy('governorate');

        $trendsByGovernorate = [];
        foreach (array_keys(config('jordan')) as $governorate) {
            $trendsByGovernorate[$governorate] = [
                'service_fee_revenue' => $this->trendSeries(
                    $feesByGovernorate->get($governorate, collect())->pluck('total', 'day'), $firstDay, money: true,
                ),
                'registrations' => $this->trendSeries(
                    $registrationsByGovernorate->get($governorate, collect())->pluck('total', 'day'), $firstDay,
                ),
            ];
        }

        return response()->json([
            'service_fee_revenue' => $this->trendSeries($dailyFees, $firstDay, money: true),
            'registrations' => $this->trendSeries($dailyRegistrations, $firstDay),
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
            'recent_activity' => Pharmacy::query()
                ->whereColumn('updated_at', '>', 'created_at')
                ->latest('updated_at')
                ->orderByDesc('id')
                ->limit(5)
                ->get(['id', 'name_en', 'status', 'updated_at']),
            'recent_pharmacies' => Pharmacy::query()
                ->latest()
                ->orderByDesc('id')
                ->limit(5)
                ->get(['id', 'name_en', 'status', 'created_at']),
        ]);
    }

    private function trendSeries(Collection $totals, CarbonInterface $firstDay, bool $money = false): array
    {
        return array_map(function (int $offset) use ($totals, $firstDay, $money): array {
            $day = $firstDay->copy()->addDays($offset)->toDateString();

            return ['date' => $day, 'total' => $money ? (string) $totals->get($day, '0.000') : (int) $totals->get($day, 0)];
        }, range(0, 29));
    }
}
