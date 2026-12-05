<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\InventoryItem;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
        ] + ($prescriptionMatch ? ['strength' => ['required', 'string', 'max:50']] : []));
        $query = InventoryItem::query()->publicMedicineSearch($filters['search'], today('Asia/Amman')->toDateString())
            ->with('pharmacy.acceptedInsurers');

        if ($prescriptionMatch) {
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
                $query->having('distance_km', '<=', $radius);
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
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'medicine_id' => ['nullable', 'integer', 'min:1'],
            'city' => ['nullable', 'string', 'max:100'],
            'radius' => ['nullable', 'integer', Rule::in([2, 5, 10, 20])],
            'open_now' => ['sometimes', 'boolean'],
            'in_stock' => ['sometimes', 'boolean'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', Rule::in([6, 9, 12, 24])],
        ]);
        $now = now('Asia/Amman');
        $date = $now->toDateString();
        $term = $filters['search'] ?? null;
        $medicineId = $filters['medicine_id'] ?? null;
        $browsing = $term === null && $medicineId === null;
        $inStock = $request->boolean('in_stock', true);
        $hasStock = fn ($batches) => $batches->eligibleOn($date)->whereColumn('quantity_on_hand', '>', 'quantity_held');
        $matches = fn ($items) => $items->where('is_listed', true)
            ->when($medicineId !== null, fn ($items) => $items->where('medicine_id', $medicineId),
                fn ($items) => $items->when($term !== null, fn ($items) => $items
                    ->whereHas('medicine', fn ($medicine) => $medicine->matchingCatalogSearch($term))));
        $available = fn ($items) => $matches($items)->whereHas('batches', $hasStock);
        $catalog = $inStock ? $available : $matches;
        $base = Pharmacy::query()->searchable()->whereHas('inventoryItems', $catalog)
            ->withExists(['inventoryItems as has_available_medicine' => $available]);

        if ($request->boolean('open_now')) {
            $day = strtolower($now->format('l'));
            $clock = $now->format('H:i');
            $openIds = Pharmacy::query()->searchable()->select('id', 'opening_hours')->cursor()
                ->filter(function (Pharmacy $pharmacy) use ($date, $day, $clock) {
                    $slots = collect($pharmacy->opening_hours)->filter(fn ($slot) => is_array($slot));
                    $dated = $slots->where('date', $date);
                    return ($dated->isNotEmpty() ? $dated : $slots->where('day', $day))
                        ->contains(fn ($slot) => isset($slot['opens_at'], $slot['closes_at'])
                            && $slot['opens_at'] <= $clock && $slot['closes_at'] > $clock);
                })->pluck('id')->all();
            $base->whereIntegerInRaw('id', $openIds);
        }

        $user = Auth::guard('sanctum')->user();
        $address = $user?->is_active && $user->platform_role === PlatformRole::Customer
            ? $user->savedAddress()->first() : null;
        $local = (clone $base)->when($filters['city'] ?? null, fn ($query, $city) => $query->where('city', $city));
        $query = $local;
        $scope = $address ? 'local' : 'country_without_address';
        if ($address) {
            $distance = '12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)'
                .' + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2))))';
            $coordinates = [$address->latitude, $address->latitude, $address->longitude];
            $radius = $filters['radius'] ?? 20;
            $query = (clone $local)->whereRaw($distance.' <= ?', [...$coordinates, $radius]);
            if (!$query->exists() && $radius < 20) {
                $query = (clone $local)->whereRaw($distance.' <= ?', [...$coordinates, 20]);
                $scope = 'expanded';
            }
            if (!$query->exists()) {
                $query = clone $base;
                $scope = 'country';
            }
            $query->selectRaw($distance.' AS distance_km', $coordinates);
        }

        if ($browsing) {
            $pharmacyIds = (clone $query)->select('pharmacies.id')->reorder();
            $page = Medicine::query()->whereHas('inventoryItems', fn ($items) => $catalog($items)
                ->whereIn('pharmacy_id', $pharmacyIds))
                ->orderBy('name_en')->orderBy('id')->paginate($filters['per_page'] ?? 9, [
                    'id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit',
                ]);
            return $this->groupedResponse($page, $page->items(), $scope, $address !== null, 'catalog');
        }

        $query->with(['inventoryItems' => fn ($items) => $catalog($items)->with('medicine')
            ->withAvailableQuantity($date)->orderByDesc('available_quantity')->orderBy('id')]);
        $query->orderByDesc('has_available_medicine');
        if ($address) {
            $query->orderBy('distance_km');
        }
        $page = $query->orderBy('name_en')->orderBy('id')->paginate($filters['per_page'] ?? 10);
        $data = $page->getCollection()->map(function (Pharmacy $pharmacy) use ($request) {
            $listings = $pharmacy->inventoryItems->map(function (InventoryItem $item) use ($request, $pharmacy) {
                $item->setRelation('pharmacy', $pharmacy);
                return (new MedicineSearchResource($item))->resolve($request) + ['stock_status' => $item->stockStatus()];
            });
            return [
                'id' => $pharmacy->id,
                'name_ar' => $pharmacy->name_ar,
                'name_en' => $pharmacy->name_en,
                'city' => $pharmacy->city,
                'phone' => $pharmacy->contactPhone(),
                'coordinates' => [(float) $pharmacy->latitude, (float) $pharmacy->longitude],
                'distance_km' => $pharmacy->distance_km === null ? null : round((float) $pharmacy->distance_km, 1),
                'profile_url' => route('customer.pharmacies.profile', $pharmacy, absolute: false),
                'photo_url' => $pharmacy->photoUrl('profile'),
                'listings' => $listings,
            ];
        });
        return $this->groupedResponse($page, $data, $scope, $address !== null, 'pharmacies');
    }

    private function groupedResponse(\Illuminate\Pagination\LengthAwarePaginator $page, iterable $data, string $scope, bool $hasAddress, string $view): JsonResponse
    {
        return response()->json([
            'data' => $data,
            'cities' => Pharmacy::query()->searchable()->whereNotNull('city')->distinct()->orderBy('city')->pluck('city'),
            'meta' => ['scope' => $scope, 'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(), 'total' => $page->total(), 'has_address' => $hasAddress, 'view' => $view],
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
