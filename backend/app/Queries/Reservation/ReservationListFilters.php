<?php

namespace App\Queries\Reservation;

use App\Enums\ReservationStatus;
use App\Support\AmmanDates;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

final class ReservationListFilters
{
    public function apply(Builder $reservations, Request $request, array $filters, bool $ownerView, bool $bookerSearch): bool
    {
        if ($request->boolean('today')) {
            $day = CarbonImmutable::today(AmmanDates::ZONE);
            $reservations->where(fn (Builder $open) => $open->where('status', ReservationStatus::Pending->value)
                ->orWhere(fn (Builder $pickups) => $pickups->where('status', ReservationStatus::Confirmed->value)
                    ->where('pickup_deadline', '>=', $day->utc())->where('pickup_deadline', '<', $day->addDay()->utc())));
        }

        if (($filters['issue'] ?? null) === 'blocked_stock') {
            $reservations->blockedByStock();
        }

        if (isset($filters['status'])) {
            $reservations->where('status', $filters['status']);
        }

        if (isset($filters['governorate'])) {
            $reservations->whereHas('pharmacy', fn (Builder $query) => $query->where('governorate', $filters['governorate']));
        }

        if (($filters['deadline'] ?? null) === 'awaiting_response') {
            $reservations->awaitingResponse()->orderBy('response_deadline');
        } elseif (($filters['deadline'] ?? null) === 'upcoming') {
            $reservations->nearingDeadline()
                ->orderByRaw('CASE WHEN status = ? THEN response_deadline ELSE pickup_deadline END',
                    [ReservationStatus::Pending->value]);
        }

        $byCompletion = ($filters['date_basis'] ?? null) === 'completed';
        if ($byCompletion) {
            $reservations->where('status', ReservationStatus::Completed->value);
        }
        if ($request->boolean('has_service_fee')) {
            $reservations->where('status', ReservationStatus::Completed->value)
                ->where('pricing_currency', 'JOD')->whereNotNull('service_fee');
        }
        AmmanDates::filter($reservations, $byCompletion ? 'status_changed_at' : 'created_at', $filters);

        if (isset($filters['search'])) {
            $pattern = '%'.strtr($filters['search'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $id = ltrim($filters['search'], '#');
            $reservations->where(function (Builder $query) use ($pattern, $ownerView, $id, $bookerSearch): void {
                $query->whereRaw("code LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereHas('pharmacy', fn (Builder $pharmacy) => $pharmacy
                        ->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
                if (! $ownerView && ctype_digit($id) && strlen($id) <= 19) {
                    $query->orWhere('id', (int) $id);
                    if ($bookerSearch) {
                        $query->orWhere('user_id', (int) $id);
                    }
                }
                if ($bookerSearch) {
                    $query->orWhereHas('user', fn (Builder $user) => $user->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]));
                }
                if ($ownerView) {
                    $query->orWhereHas('items', fn (Builder $item) => $item->whereRaw("medicine_name_snapshot LIKE ? ESCAPE '!'", [$pattern])
                        ->orWhereHas('inventoryItem.medicine', fn (Builder $medicine) => $medicine
                            ->whereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern])
                            ->orWhereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])));
                }
            });
        }

        return $byCompletion;
    }
}
