<?php

namespace App\Actions\Reservation;

use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

final class ReadReservationWeek
{
    private const EVENT = "CASE status WHEN 'pending' THEN response_deadline
        WHEN 'confirmed' THEN pickup_deadline ELSE status_changed_at END";

    public function execute(Builder $scope, Request $request, ?string $day, bool $owner): JsonResponse
    {
        $today = CarbonImmutable::today(AmmanDates::ZONE);
        $start = $today->startOfWeek(CarbonImmutable::SATURDAY);
        $until = $start->addWeek();
        $selected = $day ? AmmanDates::start($day) : $today;
        if ($selected->lt($start) || $selected->gte($until)) {
            throw ValidationException::withMessages(['day' => [__('validation.in', ['attribute' => 'day'])]]);
        }

        // Reuse the authorized, filtered list without loading customers, items or documents.
        $events = $scope->withoutEagerLoads()->reorder()->select(['id', 'code', 'pharmacy_id', 'status'])
            ->selectRaw(self::EVENT.' AS event_time')->withCasts(['event_time' => 'datetime']);
        $bucket = AmmanDates::bucket('('.self::EVENT.')', false, $start, $until, $scope->getConnection()->getDriverName());
        $counts = $this->inPeriod(clone $events, $start, $until)
            ->select('status')->selectRaw("$bucket AS event_day, COUNT(*) AS total")
            ->groupBy('event_day', 'status')->get()->groupBy('event_day');

        $days = [];
        for ($date = $start; $date->lt($until); $date = $date->addDay()) {
            $key = $date->toDateString();
            $totals = ['pending' => 0, 'confirmed' => 0, 'completed' => 0, 'expired' => 0];
            foreach ($counts->get($key, []) as $row) {
                $totals[$row->status->value] = (int) $row->total;
            }
            $days[] = ['date' => $key, ...$totals];
        }

        $this->inPeriod($events, $selected, $selected->addDay())
            ->with('pharmacy:id,name_en,name_ar,governorate')->orderBy('event_time');
        $present = fn (Reservation $entry) => [
            'id' => $entry->id, 'code' => $entry->code, 'status' => $entry->status->value,
            'event_time' => $entry->event_time->toISOString(),
            'pharmacy' => $entry->pharmacy?->only(['id', 'name_ar', 'name_en', 'governorate']),
        ];

        $week = ['today' => $today->toDateString(), 'selected' => $selected->toDateString(), 'days' => $days];
        if (! $owner) {
            $week['alerts'] = (clone $events)->whereIn('status', ['pending', 'confirmed'])
                ->orderBy('id')->limit(4)->get()->map($present);
        } elseif ($selected->isSameDay($today)) {
            // The owner's existing priority list already contains today's actionable rows.
            return response()->json(['week' => $week]);
        }

        $events = AdminTableSort::apply($request, $events, [
            'reservation' => 'id', 'booked_at' => 'event_time', 'status' => 'status',
            'pharmacy' => Pharmacy::query()->select('name_en')->whereColumn('pharmacies.id', 'reservations.pharmacy_id'),
            'pharmacy_ar' => Pharmacy::query()->select('name_ar')->whereColumn('pharmacies.id', 'reservations.pharmacy_id'),
        ]);
        $page = $events->orderBy('id')->paginate(AdminPageSize::fromRequest($request, 10))->through($present);

        return response()->json(['week' => $week, 'data' => $page->items(), 'meta' => [
            'total' => $page->total(), 'last_page' => $page->lastPage(), 'current_page' => $page->currentPage(),
        ]]);
    }

    private function inPeriod(Builder $events, CarbonImmutable $start, CarbonImmutable $end): Builder
    {
        // Compare the stored UTC columns directly so the date predicates can use indexes.
        return $events->where(function (Builder $period) use ($start, $end) {
            foreach (['response_deadline' => ['pending'], 'pickup_deadline' => ['confirmed'],
                'status_changed_at' => ['completed', 'expired']] as $column => $states) {
                $period->orWhere(fn (Builder $query) => $query->whereIn('status', $states)
                    ->where($column, '>=', $start->utc())->where($column, '<', $end->utc()));
            }
        });
    }
}
