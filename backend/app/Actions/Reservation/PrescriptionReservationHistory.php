<?php

namespace App\Actions\Reservation;

use App\Enums\ReservationStatus;
use App\Models\Reservation;
use App\Models\Prescription;
use Illuminate\Support\Collection;

class PrescriptionReservationHistory
{
    public function ancestors(Reservation $reservation): Collection
    {
        $chain = collect([$reservation]);
        while ($reservation->continued_from_reservation_id !== null) {
            $parent = Reservation::query()->where('user_id', $reservation->user_id)
                ->find($reservation->continued_from_reservation_id);
            if ($parent === null) {
                break;
            }
            $chain->prepend($parent);
            $reservation = $parent;
        }

        return $chain;
    }

    public function group(Reservation $reservation): Collection
    {
        $chain = $this->ancestors($reservation);
        while ($next = $reservation->prescriptionContinuation()->where('user_id', $reservation->user_id)->first()) {
            $chain->push($next);
            $reservation = $next;
        }

        return $chain;
    }

    public function reusablePickupDocuments(Collection $chain): ?Prescription
    {
        $ids = $chain->pluck('prescription_id')->filter()->unique();
        if ($ids->isEmpty()) {
            return null;
        }

        return Prescription::query()->where('user_id', $chain->first()->user_id)
            ->whereKey($ids->all())->whereNotNull('picker_id_path')->whereNull('image_deleted_at')
            ->latest('id')->get()->first(fn (Prescription $document) => $document->hasPickupDocuments());
    }

    public function remaining(Collection $chain): ?array
    {
        $latest = $chain->last();
        $saved = $latest->prescription_remainder ?? [];
        if ($chain->count() === 1 && $saved === []) {
            return null;
        }

        $failed = $chain->filter(fn (Reservation $reservation) => in_array($reservation->status, [
            ReservationStatus::Rejected, ReservationStatus::Cancelled, ReservationStatus::Expired,
        ], true));
        $accounted = $saved['accounted_failed_ids'] ?? [];
        $items = $saved['items'] ?? [];

        foreach ($failed->whereNotIn('id', $accounted) as $reservation) {
            foreach ($reservation->items as $line) {
                [$name, $strength] = array_pad(explode(' · ', $line->medicine_name_snapshot, 3), 2, '');
                $items[] = ['name' => $name, 'strength' => $strength, 'quantity' => $line->quantity];
            }
        }
        $items = collect($items)->groupBy(fn (array $item) => json_encode([$item['name'], $item['strength']]))
            ->map(fn (Collection $same) => array_replace($same->first(), ['quantity' => $same->sum('quantity')]))
            ->values()->all();
        $failedIds = $failed->pluck('id')->values()->all();
        $excluded = $chain->whereNotIn('id', $failedIds)->pluck('pharmacy_id')->unique()->values()->all();

        return [
            'items' => $items,
            'exclude_pharmacy_ids' => $excluded,
            'accounted_failed_ids' => $failedIds,
            'version' => hash('sha256', json_encode([$items, $failedIds], JSON_THROW_ON_ERROR)),
        ];
    }
}
