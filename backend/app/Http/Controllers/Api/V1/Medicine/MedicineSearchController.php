<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\DemoMedicinePhotos;
use Carbon\CarbonInterface;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class MedicineSearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $prescriptionMatch = $request->routeIs('api.v1.prescriptions.matches');
        if (!$prescriptionMatch && $request->query('group_by') === 'pharmacy') {
            return $this->pharmacyResults($request);
        }
        if ($prescriptionMatch) {
            $user = $request->user();
            abort_unless($user->is_active && $user->platform_role === PlatformRole::Customer, 403);
        }

        $filters = $request->validate([
            'search' => ['required', 'string', 'max:150'],
            'radius' => ['nullable', 'integer', Rule::in([2, 5, 10, 20])],
            'sort' => ['nullable', Rule::in(['distance', 'price'])],
            'insurer_id' => ['nullable', 'integer', Rule::exists('insurance_companies', 'id')->where('is_active', true)],
        ] + ($prescriptionMatch ? ['strength' => ['nullable', 'string', 'max:50']] : []));
        $query = InventoryItem::query()->publicMedicineSearch($filters['search'], today('Asia/Amman')->toDateString())
            ->with('pharmacy.acceptedInsurers');

        if ($prescriptionMatch && isset($filters['strength'])) {
            $query->whereHas('medicine', fn ($medicine) => $medicine->matchingPrescriptionStrength($filters['strength']));
        }

        $sort = $filters['sort'] ?? null;
        $radius = $filters['radius'] ?? null;
        $nearby = $radius !== null || $sort === 'distance';

        if ($nearby) {
            $customer = Auth::guard('sanctum')->user();
            abort_unless($customer !== null, 401, 'Sign in to search by distance.');
            abort_unless($customer->is_active && $customer->platform_role === PlatformRole::Customer, 403);
            $address = $customer->savedAddress()->first();
            if ($address === null) {
                throw ValidationException::withMessages(['address' => 'Save your address before searching nearby.']);
            }

            $distance = Pharmacy::query()->whereColumn('pharmacies.id', 'inventory_items.pharmacy_id')
                ->selectRaw('12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)
                    + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2))))',
                    [$address->latitude, $address->latitude, $address->longitude]);
            $query->addSelect(['distance_km' => $distance]);
            if ($radius !== null) {
                $query->whereRaw('('.$distance->toSql().') <= ?', [...$distance->getBindings(), (int) $radius]);
            }
        }

        if (isset($filters['insurer_id'])) {
            $query->whereHas('pharmacy.acceptedInsurers', fn ($insurers) => $insurers->whereKey($filters['insurer_id']));
        }

        if ($sort === 'price') {
            $query->reorder('selling_price')->orderBy('id');
        } elseif ($nearby) {
            $query->reorder('distance_km')->orderBy('id');
        }

        $results = $query->paginate(10);
        if (! $prescriptionMatch) {
            $results->withQueryString();
        }
        $response = MedicineSearchResource::collection($results)->response();

        return ($nearby || $prescriptionMatch) ? $response->header('Cache-Control', 'private, no-store') : $response;
    }

    private function pharmacyResults(Request $request): JsonResponse
    {
        [$filters, $inStock, $noInsurance] = $this->pharmacyFilters($request);
        $now = now('Asia/Amman');
        $date = $now->toDateString();
        $term = $filters['search'] ?? null;
        $medicineId = $filters['medicine_id'] ?? null;
        $browsing = $term === null && $medicineId === null;
        $directory = $browsing && $request->boolean('browse_pharmacies');
        [$catalog, $available] = $this->pharmacyInventoryFilters($term, $medicineId, $date, $inStock);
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

        $locations = (clone $base)
            ->when($directory && ! $inStock, fn ($query) => $query->whereHas('inventoryItems', $catalog))
            ->whereNotNull('city')->where('city', '<>', '')
            ->select('governorate', 'city')->distinct()->orderBy('city')->get();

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
        [$query, $scope] = $this->pharmacyArea($base, $filters, $address);
        $mapPoints = $request->boolean('include_map') ? $this->pharmacyMapPoints($query, $catalog, $now) : null;

        if ($directory) {
            $page = $query->paginate($filters['per_page'] ?? 10);
            $data = $page->getCollection()->map(fn (Pharmacy $pharmacy) => $this->pharmacyIdentity($pharmacy) + ['listings' => []]);

            return $this->groupedResponse($page, $data, $scope, $address !== null, 'pharmacies', $locations, $location, $mapPoints);
        }

        if ($browsing) {
            $filterByPharmacy = $inStock || ($address !== null && ($filters['radius'] ?? 20) !== 'all')
                || ($filters['governorate'] ?? null) || ($filters['city'] ?? null)
                || isset($filters['insurer_id']) || $noInsurance || $request->boolean('open_now');
            $page = $this->pharmacyCatalogPage($query, $catalog, $filterByPharmacy, $filters['per_page'] ?? 9);

            return $this->groupedResponse($page, $page->items(), $scope, $address !== null, 'catalog', $locations, $location, $mapPoints);
        }

        [$page, $data] = $this->pharmacyListings($query, $catalog, $date, $filters['per_page'] ?? 10, $request);
        return $this->groupedResponse($page, $data, $scope, $address !== null, 'pharmacies', $locations, $location, $mapPoints);
    }

    /** @param  Builder<Pharmacy>  $query */
    private function pharmacyMapPoints(Builder $query, Closure $catalog, CarbonInterface $now): Collection
    {
        $map = clone $query;
        $map->with(['inventoryItems' => fn ($items) => $catalog($items)
            ->select('id', 'pharmacy_id', 'medicine_id')->with('medicine:id,name_ar,name_en')->orderBy('id')->limit(3)]);

        $points = collect();
        foreach ($map->get() as $pharmacy) {
            /** @var Pharmacy $pharmacy */
            $points->push($this->pharmacyIdentity($pharmacy) + [
                'open_now' => $pharmacy->isOpenAt($now),
                'medicines' => $pharmacy->inventoryItems->map(fn (InventoryItem $item) => $item->medicine->only(['name_ar', 'name_en'])),
            ]);
        }

        return $points;
    }

    /** @param  Builder<Pharmacy>  $query */
    private function pharmacyCatalogPage(Builder $query, Closure $catalog, bool $filterByPharmacy, int|string $perPage): LengthAwarePaginator
    {
        $pharmacyIds = (clone $query)->select('pharmacies.id')->reorder();
        $columns = ['id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit'];
        if (DemoMedicinePhotos::enabled()) {
            array_push($columns, 'catalog_status', 'demo_photos');
        }

        $page = Medicine::query()->publicCatalog()
            ->when($filterByPharmacy, fn ($medicines) => $medicines->whereHas('inventoryItems',
                fn ($items) => $catalog($items)->whereIn('pharmacy_id', $pharmacyIds)))
            ->orderBy('name_en')->orderBy('id')->paginate($perPage, $columns);
        return $page->through(fn (Medicine $medicine) => $medicine->only([
            'id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit',
        ]) + ['photo_url' => DemoMedicinePhotos::packageUrl($medicine)]);
    }

    /**
     * @param  Builder<Pharmacy>  $query
     * @return array{LengthAwarePaginator, Collection}
     */
    private function pharmacyListings(Builder $query, Closure $catalog, string $date, int|string $perPage, Request $request): array
    {
        $page = $query->with(['inventoryItems' => fn ($items) => $catalog($items)->with('medicine')
            ->withAvailableQuantity($date)->orderByDesc('available_quantity')->orderBy('id')])
            ->paginate($perPage);
        $data = $page->getCollection()->map(function (Pharmacy $pharmacy) use ($request) {
            $listings = $pharmacy->inventoryItems->map(function (InventoryItem $item) use ($request, $pharmacy) {
                $item->setRelation('pharmacy', $pharmacy);
                return (new MedicineSearchResource($item))->resolve($request) + ['stock_status' => $item->stockStatus()];
            });
            return $this->pharmacyIdentity($pharmacy) + ['listings' => $listings];
        });

        return [$page, $data];
    }

    private function pharmacyFilters(Request $request): array
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'medicine_id' => ['nullable', 'integer', 'min:1'],
            'governorate' => ['nullable', 'string', Rule::in(array_keys(config('jordan')))],
            'city' => ['nullable', 'string', 'max:100'],
            'radius' => ['nullable', 'string', Rule::in([2, 5, 10, 20, 'all'])],
            'browse_pharmacies' => ['sometimes', 'boolean'],
            'ignore_saved_location' => ['sometimes', 'boolean'],
            'open_now' => ['sometimes', 'boolean'],
            'in_stock' => ['sometimes', 'boolean'],
            'include_map' => ['sometimes', 'boolean'],
            'latitude' => ['required_with:longitude', 'numeric', 'between:29,33.5'],
            'longitude' => ['required_with:latitude', 'numeric', 'between:34.9,39.4'],
            'no_insurance' => ['sometimes', 'boolean'],
            'insurer_id' => ['nullable', 'integer', Rule::prohibitedIf($request->boolean('no_insurance')),
                Rule::exists('insurance_companies', 'id')->where('is_active', true)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', Rule::in([6, 9, 12, 24])],
        ]);

        return [$filters, $request->boolean('in_stock', true), $request->boolean('no_insurance')];
    }

    /** @return array{Closure, Closure} */
    private function pharmacyInventoryFilters(?string $term, int|string|null $medicineId, string $date, bool $inStock): array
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
    private function pharmacyArea(Builder $base, array $filters, ?object $address): array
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

    private function pharmacyIdentity(Pharmacy $pharmacy): array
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
            'insurance_companies' => $pharmacy->acceptedInsurers->map->only(['id', 'name']),
        ];
    }

    private function groupedResponse(LengthAwarePaginator $page, iterable $data, string $scope, bool $hasAddress, string $view,
        Collection $locations, array $location, ?iterable $mapPoints = null): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'cities' => $locations->pluck('city')->unique()->values(),
            'cities_by_governorate' => $locations->groupBy('governorate')->map->pluck('city'),
            'meta' => ['scope' => $scope, 'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(), 'total' => $page->total(), 'has_address' => $hasAddress, 'view' => $view, 'location' => $location],
        ] + ($mapPoints === null ? [] : ['map_points' => $mapPoints]), headers: ['Cache-Control' => 'private, no-store']);
    }
}
