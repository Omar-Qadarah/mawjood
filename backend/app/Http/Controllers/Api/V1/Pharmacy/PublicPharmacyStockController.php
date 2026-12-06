<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Support\DemoMedicinePhotos;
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
            'search' => ['nullable', 'string', 'max:150'],
            'dispensing' => ['nullable', 'in:prescription,other'],
            'page' => ['sometimes', 'integer', 'min:1'],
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
            $catalog = Medicine::query()->publicCatalog()
                ->whereHas('inventoryItems', fn (Builder $items) => $items
                    ->where('pharmacy_id', $pharmacy->id)->where('is_listed', true));
            $filterMedicines($catalog);
            $page = $catalog->orderBy('name_en')->orderBy('id')->paginate(12)->withQueryString();
            $listings = $stock->without(['medicine', 'pharmacy'])->whereIn('medicine_id', $page->pluck('id'))
                ->get()->keyBy('medicine_id');

            return response()->json([
                'data' => $page->getCollection()->map(fn (Medicine $medicine) => [
                    ...$medicine->only(['id', 'name_en', 'name_ar', 'strength_text', 'dosage_form', 'pack_size', 'pack_unit', 'currency']),
                    'photo_url' => DemoMedicinePhotos::packageUrl($medicine),
                    'listing_id' => $listings->get($medicine->id)?->id,
                    'selling_price' => $listings->get($medicine->id)?->selling_price,
                ]),
                'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            ])->header('Cache-Control', 'no-store');
        }

        $items = $stock
            ->when(isset($filters['listing']), fn ($items) => $items->whereKey($filters['listing']))
            ->whereHas('medicine', $filterMedicines)->orderBy('medicine_id')->orderBy('id')->paginate(12)->withQueryString();

        return MedicineSearchResource::collection($items)->response()->header('Cache-Control', 'no-store');
    }
}
