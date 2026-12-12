<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventoryCatalogController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'pharmacy_id' => ['required', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:150'],
        ]);

        $packages = Medicine::query()
            ->whereDoesntHave('inventoryItems', fn (Builder $items) => $items->where('pharmacy_id', $filters['pharmacy_id']))
            ->when(isset($filters['search']), fn (Builder $query) => $query->matchingCatalogSearch($filters['search']))
            ->orderBy('name_en')->orderBy('id')->limit(20)
            ->get(['id', 'name_en', 'name_ar', 'strength_text', 'pack_size', 'pack_unit', 'currency']);

        return response()->json(['data' => $packages]);
    }
}
