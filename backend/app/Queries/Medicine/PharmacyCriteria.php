<?php

namespace App\Queries\Medicine;

use App\Models\Pharmacy;
use Closure;
use Illuminate\Database\Eloquent\Builder;

final class PharmacyCriteria
{
    /** @return array{Closure, Closure} */
    public function pharmacyInventoryFilters(?string $term, int|string|null $medicineId, string $date, bool $inStock): array
    {
        $hasStock = fn ($batches) => $batches->eligibleOn($date)->whereColumn('quantity_on_hand', '>', 'quantity_held');
        $matches = fn ($items) => $items->where('is_listed', true)
            ->whereHas('medicine', fn ($medicine) => $medicine->publicCatalog())
            ->when($medicineId !== null, fn ($items) => $items->where('medicine_id', $medicineId),
                fn ($items) => $items->when($term !== null, fn ($items) => $items
                    ->whereHas('medicine', fn ($medicine) => $medicine->matchingCatalogSearch($term))));
        $available = fn ($items) => $matches($items)->whereHas('batches', $hasStock);
        $catalog = $inStock ? $available : $matches;

        return [$catalog, $available];
    }

    /**
     * @param  Builder<Pharmacy>  $base
     * @return array{Builder<Pharmacy>, string}
     */
    public function pharmacyArea(Builder $base, array $filters, ?object $address): array
    {
        $governorate = $filters['governorate'] ?? null;
        $city = $filters['city'] ?? null;
        $area = (clone $base)
            ->when($governorate, fn ($query) => $query->where('governorate', $governorate))
            ->when($city, fn ($query) => $query->where('city', $city));
        $query = $area;
        $radius = $filters['radius'] ?? 20;
        $scope = $governorate || $city ? 'area'
            : ($radius === 'all' ? 'nationwide' : ($address ? 'local' : 'country_without_address'));
        if ($address) {
            $distance = '12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)'
                .' + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2))))';
            $coordinates = [$address->latitude, $address->latitude, $address->longitude];
            if ($scope === 'local') {
                $query = (clone $area)->whereRaw($distance.' <= ?', [...$coordinates, (int) $radius]);
                if (! $query->exists() && (int) $radius < 20) {
                    $query = (clone $area)->whereRaw($distance.' <= ?', [...$coordinates, 20]);
                    $scope = 'expanded';
                }
                if (! $query->exists()) {
                    $query = $area;
                    $scope = 'country';
                }
            }
            $query->selectRaw($distance.' AS distance_km', $coordinates);
        }

        $query->orderByDesc('has_available_medicine');
        if ($address) {
            $query->orderBy('distance_km');
        }
        $query->orderBy('name_en')->orderBy('id');
        $query->with('acceptedInsurers');

        return [$query, $scope];
    }
}
