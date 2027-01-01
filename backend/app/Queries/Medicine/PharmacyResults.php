<?php

namespace App\Queries\Medicine;

use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\InventoryItem;
use App\Models\Pharmacy;
use Carbon\CarbonInterface;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;

final class PharmacyResults
{
    /** @param  Builder<Pharmacy>  $query */
    public function pharmacyMapPoints(Builder $query, Closure $catalog, CarbonInterface $now): Collection
    {
        $map = clone $query;
        $map->with(['inventoryItems' => fn ($items) => $catalog($items)
            ->select('id', 'pharmacy_id', 'medicine_id')->with('medicine:id,name_ar,name_en')->orderBy('id')->limit(3)]);

        $points = collect();
        foreach ($map->get() as $pharmacy) {
            /** @var Pharmacy $pharmacy */
            $points->push($this->pharmacyIdentity($pharmacy) + [
                'open_now' => $pharmacy->isOpenAt($now),
                'medicines' => $pharmacy->inventoryItems->map(fn (InventoryItem $item) => $item->medicine->only(['id', 'name_ar', 'name_en'])),
            ]);
        }

        return $points;
    }

    /**
     * @param  Builder<Pharmacy>  $query
     * @return array{LengthAwarePaginator, Collection}
     */
    public function pharmacyListings(Builder $query, Closure $catalog, CarbonInterface $now, int|string $perPage, Request $request): array
    {
        $page = $query->with(['inventoryItems' => fn ($items) => $catalog($items)->with('medicine.ingredients.activeIngredient')
            ->withAvailableQuantity($now->toDateString())->orderByDesc('available_quantity')->orderBy('id')])
            ->paginate($perPage);
        $data = $page->getCollection()->map(function (Pharmacy $pharmacy) use ($request, $now) {
            $listings = $pharmacy->inventoryItems->map(function (InventoryItem $item) use ($request, $pharmacy) {
                $item->setRelation('pharmacy', $pharmacy);
                return (new MedicineSearchResource($item))->resolve($request) + ['stock_status' => $item->stockStatus()];
            });
            return $this->pharmacyIdentity($pharmacy) + ['open_now' => $pharmacy->isOpenAt($now), 'listings' => $listings];
        });

        return [$page, $data];
    }

    public function pharmacyIdentity(Pharmacy $pharmacy): array
    {
        return [
            'id' => $pharmacy->id,
            'name_ar' => $pharmacy->name_ar,
            'name_en' => $pharmacy->name_en,
            'city' => $pharmacy->city,
            'address' => $pharmacy->address,
            'phone' => $pharmacy->contactPhone(),
            'coordinates' => [$pharmacy->latitude === null ? null : (float) $pharmacy->latitude,
                $pharmacy->longitude === null ? null : (float) $pharmacy->longitude],
            'distance_km' => $pharmacy->distance_km === null ? null : round((float) $pharmacy->distance_km, 1),
            'profile_url' => route('customer.pharmacies.profile', $pharmacy, absolute: false),
            'photo_url' => $pharmacy->photoUrl('profile'),
            'average_score' => $pharmacy->average_score === null ? null : round((float) $pharmacy->average_score, 1),
            'rating_count' => (int) $pharmacy->rating_count,
            'insurance_companies' => $pharmacy->acceptedInsurers->map->only(['id', 'name', 'name_ar', 'name_en']),
        ];
    }
}
