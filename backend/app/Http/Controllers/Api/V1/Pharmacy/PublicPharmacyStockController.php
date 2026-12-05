<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicPharmacyStockController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy): JsonResponse
    {
        abort_unless($pharmacy->status === PharmacyStatus::Active, 404, 'This pharmacy is no longer available for pickup.');
        $filters = $request->validate([
            'listing' => ['sometimes', 'integer', 'min:1'],
            'search' => ['nullable', 'string', 'max:100'],
            'dispensing' => ['nullable', 'in:prescription,other'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $items = $pharmacy->inventoryItems()->publicStock(today('Asia/Amman')->toDateString())
            ->when(isset($filters['listing']), fn ($items) => $items->whereKey($filters['listing']))
            ->whereHas('medicine', function ($medicine) use ($filters): void {
                if (isset($filters['search'])) {
                    $medicine->matchingCatalogSearch($filters['search']);
                }
                if ($dispensing = $filters['dispensing'] ?? null) {
                    $medicine->where('dispensing_class', $dispensing === 'prescription' ? '=' : '!=', 'prescription');
                }
            })->orderBy('medicine_id')->orderBy('id')->paginate(12)->withQueryString();

        return MedicineSearchResource::collection($items)->response()->header('Cache-Control', 'no-store');
    }
}
