<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Queries\Medicine\PharmacyResults;
use App\Queries\Medicine\PharmacyCatalog;
use App\Queries\Medicine\PharmacyCriteria;
use App\Http\Requests\Api\V1\Medicine\PharmacySearchFilters;
use App\Actions\Medicine\FindMedicineMatchesAction;
use App\Enums\PlatformRole;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;

final class GroupedPharmacySearch
{
    public function __construct(
        private readonly FindMedicineMatchesAction $matches,
        private readonly PharmacyResults $results,
        private readonly PharmacyCatalog $catalogPage,
        private readonly PharmacyCriteria $criteria,
        private readonly PharmacySearchFilters $filters,
    ) {}

    public function respond(Request $request, ?Collection $prescription = null): JsonResponse
    {
        [$filters, $inStock, $noInsurance] = $this->filters->pharmacyFilters($request);
        $now = now('Asia/Amman');
        $date = $now->toDateString();
        $term = $filters['search'] ?? null;
        $medicineId = $filters['medicine_id'] ?? null;
        $browsing = $prescription === null && $term === null && $medicineId === null;
        $directory = $browsing && $request->boolean('browse_pharmacies');
        [$catalog, $available] = $this->criteria->pharmacyInventoryFilters($term, $medicineId, $date, $inStock);
        if ($prescription !== null) {
            $complete = $prescription->filter(fn ($match) => $match['matched_lines'] === count($match['items']));
            if ($request->boolean('in_stock')) {
                $prescription = $complete;
            }
            $ids = $prescription->flatMap(fn ($match) => collect($match['items'])
                ->flatMap(fn ($line) => $line['packages']->pluck('id')))->unique()->values()->all();
            $catalog = fn ($items) => $items->whereIntegerInRaw('inventory_items.id', $ids)
                ->when($medicineId, fn ($query) => $query->where('medicine_id', $medicineId));
            // Recommended order ranks a full prescription ahead of partial stock.
            $available = fn ($items) => $items->whereIntegerInRaw('inventory_items.pharmacy_id', $complete->keys()->all());
        }
        $base = Pharmacy::query()->searchable()
            ->when(! $directory || $inStock, fn ($query) => $query->whereHas('inventoryItems', $catalog))
            ->withExists(['inventoryItems as has_available_medicine' => $available])
            ->when(isset($filters['insurer_id']), fn ($query) => $query
                ->whereHas('acceptedInsurers', fn ($insurers) => $insurers->whereKey($filters['insurer_id'])))
            ->when($noInsurance, fn ($query) => $query->whereDoesntHave('acceptedInsurers'));

        if ($request->boolean('open_now')) {
            $openIds = Pharmacy::query()->searchable()->select('id', 'opening_hours')->cursor()
                ->filter(fn (Pharmacy $pharmacy) => $pharmacy->isOpenAt($now) === true)->pluck('id')->all();
            $base->whereIntegerInRaw('id', $openIds);
        }

        $user = Auth::guard('sanctum')->user();
        $savedAddress = $user?->is_active && $user->anonymized_at === null && $user->platform_role === PlatformRole::Customer
            ? $user->savedAddress()->first() : null;
        $address = isset($filters['latitude'], $filters['longitude'])
            ? (object) ['latitude' => $filters['latitude'], 'longitude' => $filters['longitude']]
            : ($request->boolean('ignore_saved_location') ? null : $savedAddress);
        $location = [
            'saved_city' => $savedAddress?->city,
            'source' => $address === null ? null : ($address === $savedAddress ? 'saved' : 'temporary'),
        ];
        [$query, $scope] = $this->criteria->pharmacyArea($base, $filters, $address);
        if (! $browsing) {
            $query->withCustomerRating();
        }
        if (! $browsing && $address && ($filters['sort'] ?? null) === 'distance') {
            $query->reorder('distance_km')->orderBy('pharmacies.name_en')->orderBy('pharmacies.id');
        } elseif (! $browsing && ($filters['sort'] ?? null) === 'rating') {
            $query->reorder('average_score', 'desc')->orderByDesc('rating_count')->orderBy('pharmacies.name_en')->orderBy('pharmacies.id');
        }
        if ($request->boolean('map_only')) {
            return response()->json([
                'map_points' => $this->results->pharmacyMapPoints($query, $catalog, $now),
            ], headers: ['Cache-Control' => 'private, no-store']);
        }

        $matches = null;
        if (isset($filters['matches']) && $term !== null && $medicineId === null) {
            $matches = $this->matches->execute(
                $query, $catalog, $term, (int) ($filters['matches_page'] ?? 1), (int) ($filters['matches_per_page'] ?? 4)
            );
            if ($filters['matches'] === 'only') {
                return response()->json(['matches' => $matches], headers: ['Cache-Control' => 'private, no-store']);
            }
        }

        $locations = (clone $base)
            ->when($directory && ! $inStock, fn ($query) => $query->whereHas('inventoryItems', $catalog))
            ->whereNotNull('city')->where('city', '<>', '')
            ->select('governorate', 'city')->distinct()->orderBy('city')->get();
        $mapPoints = $request->boolean('include_map') ? $this->results->pharmacyMapPoints($query, $catalog, $now) : null;

        if ($directory) {
            $page = $query->paginate($filters['per_page'] ?? 10);
            $data = $page->getCollection()->map(fn (Pharmacy $pharmacy) => $this->results->pharmacyIdentity($pharmacy) + ['listings' => []]);

            return $this->groupedResponse($page, $data, $scope, $address !== null, 'pharmacies', $locations, $location, $mapPoints);
        }

        if ($browsing) {
            $filterByPharmacy = $inStock || ($address !== null && ($filters['radius'] ?? 20) !== 'all')
                || ($filters['governorate'] ?? null) || ($filters['city'] ?? null)
                || isset($filters['insurer_id']) || $noInsurance || $request->boolean('open_now');
            $page = $this->catalogPage->pharmacyCatalogPage($query, $catalog, $filterByPharmacy, $filters['per_page'] ?? 9);

            return $this->groupedResponse($page, $page->items(), $scope, $address !== null, 'catalog', $locations, $location, $mapPoints);
        }

        [$page, $data] = $this->results->pharmacyListings($query, $catalog, $now, $filters['per_page'] ?? 10, $request);
        if ($prescription !== null) {
            $data = $data->map(function (array $row) use ($prescription) {
                $match = $prescription->get($row['id']);
                $listings = $row['listings']->keyBy('id');
                $row['partial'] = $match['matched_lines'] < count($match['items']);
                $row['prescription_items'] = array_map(fn ($line) => [
                    ...$line,
                    'packages' => $line['packages']->pluck('id')->map(fn ($id) => $listings->get($id))->filter()->values(),
                ], $match['items']);

                return $row;
            });
        }

        return $this->groupedResponse($page, $data, $scope, $address !== null, 'pharmacies', $locations, $location, $mapPoints, $matches);
    }

    private function groupedResponse(LengthAwarePaginator $page, iterable $data, string $scope, bool $hasAddress, string $view,
        Collection $locations, array $location, ?iterable $mapPoints = null, ?array $matches = null): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'cities' => $locations->pluck('city')->unique()->values(),
            'cities_by_governorate' => $locations->groupBy('governorate')->map->pluck('city'),
            'meta' => ['scope' => $scope, 'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(), 'total' => $page->total(), 'has_address' => $hasAddress, 'view' => $view, 'location' => $location],
        ] + ($mapPoints === null ? [] : ['map_points' => $mapPoints])
          + ($matches === null ? [] : ['matches' => $matches]), headers: ['Cache-Control' => 'private, no-store']);
    }
}
