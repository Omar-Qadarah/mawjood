<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PublicPharmacyStockController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy): JsonResponse
    {
        abort_unless($pharmacy->status === PharmacyStatus::Active, 404, 'This pharmacy is no longer available for pickup.');
        $filters = $request->validate([
            'catalog' => ['sometimes', 'boolean'],
            'listing' => ['sometimes', 'integer', 'min:1', Rule::prohibitedIf($request->boolean('catalog'))],
            'listing_ids' => ['sometimes', 'array', 'list', 'min:1', 'max:100', 'prohibits:listing', Rule::prohibitedIf($request->boolean('catalog'))],
            'listing_ids.*' => ['required', 'integer', 'min:1', 'distinct'],
            'search' => ['nullable', 'string', 'max:150'],
            'dispensing' => ['nullable', 'in:prescription,other'],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', Rule::in([10, 20, 50, 100])],
            'in_stock' => ['sometimes', 'boolean'],
            'sort' => ['sometimes', Rule::in(['asc', 'desc', 'priceAsc', 'priceDesc'])],
            'lang' => ['sometimes', Rule::in(['ar', 'en'])],
            'medicine_id' => ['sometimes', 'integer', 'min:1', Rule::prohibitedIf(! $request->boolean('catalog'))],
        ]);

        $date = today('Asia/Amman')->toDateString();
        $filterMedicines = function (Builder $medicine) use ($filters): void {
            if (isset($filters['search'])) {
                $medicine->matchingCatalogSearch($filters['search']);
            }
            if ($dispensing = $filters['dispensing'] ?? null) {
                $medicine->where('dispensing_class', $dispensing === 'prescription' ? '=' : '!=', 'prescription');
            }
        };
        $stock = $pharmacy->inventoryItems()->publicStock($date);

        if ($request->boolean('catalog')) {
            $listed = fn (Builder $items) => $items->where('pharmacy_id', $pharmacy->id)->where('is_listed', true);
            $catalog = Medicine::query()->publicCatalog()->whereHas('inventoryItems', $listed)
                ->withMin(['inventoryItems as pharmacy_selling_price' => $listed], 'selling_price');
            if (isset($filters['medicine_id'])) {
                $catalog->whereKey($filters['medicine_id']);
            }
            if ($request->boolean('in_stock')) {
                $catalog->whereHas('inventoryItems', fn (Builder $items) => $listed($items)->publicStock($date));
            }
            $filterMedicines($catalog);
            $sort = $filters['sort'] ?? 'asc';
            if (in_array($sort, ['priceAsc', 'priceDesc'], true)) {
                $catalog->orderBy('pharmacy_selling_price', $sort === 'priceDesc' ? 'desc' : 'asc');
            }
            $nameColumn = ($filters['lang'] ?? 'en') === 'ar' ? 'name_ar' : 'name_en';
            $page = $catalog->orderBy($nameColumn, $sort === 'desc' ? 'desc' : 'asc')
                ->orderBy('id')->paginate($filters['per_page'] ?? 12)->withQueryString();
            $listings = $stock->without(['medicine', 'pharmacy'])->whereIn('medicine_id', $page->pluck('id'))
                ->get()->keyBy('medicine_id');

            return response()->json([
                'data' => $page->getCollection()->map(fn (Medicine $medicine) => [
                    ...$medicine->only(['id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit', 'currency', 'dispensing_class']),
                    'photo_url' => $medicine->publicPackagePhotoUrl(),
                    'listing_id' => $listings->get($medicine->id)?->id,
                    'available_quantity' => (int) $listings->get($medicine->id)?->available_quantity,
                    'selling_price' => $medicine->pharmacy_selling_price,
                ]),
                'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            ])->header('Cache-Control', 'no-store');
        }

        if (isset($filters['listing_ids'])) {
            return MedicineSearchResource::collection($stock->whereKey($filters['listing_ids'])->get())
                ->response()->header('Cache-Control', 'no-store');
        }

        $items = $stock
            ->when(isset($filters['listing']), fn ($items) => $items->whereKey($filters['listing']))
            ->whereHas('medicine', $filterMedicines)->orderBy('medicine_id')->orderBy('id')
            ->paginate($filters['per_page'] ?? 12)->withQueryString();

        return MedicineSearchResource::collection($items)->response()->header('Cache-Control', 'no-store');
    }
}
