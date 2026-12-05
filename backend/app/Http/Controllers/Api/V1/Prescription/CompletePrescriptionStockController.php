<?php

namespace App\Http\Controllers\Api\V1\Prescription;

use App\Actions\Prescription\FindCompletePrescriptionStockAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Prescription\SearchCompletePrescriptionRequest;
use App\Http\Resources\Api\V1\Medicine\MedicineSearchResource;
use Illuminate\Http\JsonResponse;

class CompletePrescriptionStockController extends Controller
{
    public function __invoke(SearchCompletePrescriptionRequest $request, FindCompletePrescriptionStockAction $find): JsonResponse
    {
        $page = (int) $request->validated('page', 1);
        $perPage = 10;
        $result = $find->execute($request->validated('items'), $request->validated('exclude_pharmacy_ids', []));
        $matches = $result['pharmacies'];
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
                'last_page' => max(1, (int) ceil($matches->count() / $perPage)),
                'total' => $matches->count(),
            ],
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
