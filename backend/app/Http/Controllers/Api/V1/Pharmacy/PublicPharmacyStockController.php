<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\PublicPharmacyCatalog;
use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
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
            'sort' => ['sometimes', Rule::in(['asc', 'desc'])],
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

        if ($request->boolean('catalog')) {
            $source = new PublicPharmacyCatalog($pharmacy);
            $catalog = $source->query($request->boolean('in_stock'), $date);
            if (isset($filters['medicine_id'])) {
                $catalog->whereKey($filters['medicine_id']);
            }
            $filterMedicines($catalog);
            $sort = $filters['sort'] ?? 'asc';
            $nameColumn = ($filters['lang'] ?? 'en') === 'ar' ? 'name_ar' : 'name_en';
            $page = $catalog->orderBy($nameColumn, $sort === 'desc' ? 'desc' : 'asc')
                ->orderBy('id')->paginate($filters['per_page'] ?? 12)->withQueryString();

            return response()->json([
                'data' => $source->cards($page->getCollection(), $date),
                'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
            ])->header('Cache-Control', 'no-store');
        }

        $stock = $pharmacy->inventoryItems()->publicStock($date);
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
