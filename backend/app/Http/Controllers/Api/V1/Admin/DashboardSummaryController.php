<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Queries\Dashboard\AdminTrends;
use App\Actions\Pharmacy\ReadAdminDashboard;
use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\AuditLogResource;
use App\Http\Resources\Api\V1\Admin\ReviewRequestResource;
use App\Models\AuditLog;
use App\Models\Membership;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\User;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class DashboardSummaryController extends Controller
{
    public function __construct(
        private readonly AdminTrends $series,
    ) {}

    public function __invoke(Request $request, ReadAdminDashboard $dashboard): JsonResponse
    {
        $filters = $request->validate([
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
            'period' => ['nullable', Rule::in(['all'])],
            'from' => ['nullable', 'date_format:Y-m-d', 'prohibited_if:period,all'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);
        $asOf = CarbonImmutable::now('UTC');
        $today = $asOf->setTimezone(AmmanDates::ZONE)->startOfDay();
        $to = isset($filters['to']) ? AmmanDates::start($filters['to']) : $today;
        $from = isset($filters['from']) ? AmmanDates::start($filters['from']) : $to->subDays(6);
        if ($from > $to || $from->diffInDays($to) > 365) {
            throw ValidationException::withMessages(['from' => 'Choose a date range of at most 366 days, with the start on or before the end.']);
        }

        $scoped = $dashboard->execute($filters, $asOf);
        $scoped['review_queue'] = ReviewRequestResource::collection($scoped['review_queue']);
        if (array_filter($filters) !== []) {
            return response()->json($scoped);
        }

        $totals = Pharmacy::query()
            ->selectRaw('status, COUNT(*) AS total')
            ->groupBy('status')
            ->pluck('total', 'status');

        [$daily, $dailyByGovernorate] = $this->series->trends($today);
        [$monthly, $monthlyByGovernorate] = $this->series->trends($today, monthly: true);

        $reservingCustomers = Reservation::query()
            ->where('reservations.created_at', '<', $today->addDay()->utc())
            ->selectRaw('COUNT(DISTINCT reservations.user_id) AS all_time')
            ->selectRaw('COUNT(DISTINCT CASE WHEN reservations.created_at >= ? THEN reservations.user_id END) AS last_30_days', [$today->subDays(29)->utc()])
            ->selectRaw('COUNT(DISTINCT CASE WHEN reservations.created_at >= ? THEN reservations.user_id END) AS last_7_days', [$today->subDays(6)->utc()]);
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
            ...$scoped,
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

    private function customerPeriodTotals(?Reservation $totals): array
    {
        return [
            7 => (int) ($totals?->last_7_days ?? 0),
            30 => (int) ($totals?->last_30_days ?? 0),
            'all' => (int) ($totals?->all_time ?? 0),
        ];
    }
}
