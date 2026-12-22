<?php

namespace App\Http\Controllers\Api\V1\Prescription;

use App\Actions\Prescription\FindCompletePrescriptionStockAction;
use App\Http\Controllers\Controller;
use App\Http\Controllers\Api\V1\Medicine\GroupedPharmacySearch;
use App\Http\Requests\Api\V1\Prescription\SearchCompletePrescriptionRequest;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use Illuminate\Http\JsonResponse;

class CompletePrescriptionStockController extends Controller
{
    public function __invoke(SearchCompletePrescriptionRequest $request, FindCompletePrescriptionStockAction $find, GroupedPharmacySearch $search): JsonResponse
    {
        $page = (int) $request->validated('page', 1);
        $perPage = (int) $request->validated('per_page', 10);
        $sort = $request->validated('sort', 'availability');
        $grouped = $request->validated('group_by') === 'pharmacy';
        $result = $find->execute($request->validated('items'), $request->validated('exclude_pharmacy_ids', []), $grouped);
        if ($grouped) {
            return $search->respond($request, $result['pharmacies']->keyBy('pharmacy.id'));
        }
        $matches = $result['pharmacies'];
        if ($sort !== 'availability') {
            $arabic = $request->validated('language') === 'ar';
            $matches = $matches->sortBy(function (array $match) use ($arabic): string {
                $pharmacy = $match['pharmacy'];

                return ($arabic ? $pharmacy['name_ar'] : null) ?: $pharmacy['name_en'];
            }, SORT_NATURAL | SORT_FLAG_CASE, $sort === 'name_desc');
        }

        $lastPage = max(1, (int) ceil($matches->count() / $perPage));
        $page = min($page, $lastPage);
        $data = $matches->forPage($page, $perPage)->values()->map(function (array $match) use ($request): array {
            $match['items'] = array_map(function (array $item) use ($request): array {
                $item['packages'] = MedicineSearchResource::collection($item['packages'])->resolve($request);

                return $item;
            }, $match['items']);

            return $match;
        });

        return response()->json([
            'data' => $data,
            'meta' => [
                'match_type' => $result['type'],
                'current_page' => $page,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'sort' => $sort,
                'total' => $matches->count(),
            ],
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
