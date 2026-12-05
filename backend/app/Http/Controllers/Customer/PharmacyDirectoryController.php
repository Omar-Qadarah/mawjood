<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PharmacyDirectoryController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'city' => ['nullable', 'string', 'max:100'],
            'latitude' => ['required_with:longitude', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['required_with:latitude', 'nullable', 'numeric', 'between:-180,180'],
        ]);
        $query = Pharmacy::query()->searchable()
            ->select(['id', 'name_en', 'city', 'address', 'latitude', 'longitude'])
            ->with('acceptedInsurers')
            ->when($filters['city'] ?? null, fn ($query, $city) => $query->where('city', $city));

        if (isset($filters['latitude'], $filters['longitude'])) {
            $query->selectRaw('12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)
                + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2)))) AS distance_km',
                [$filters['latitude'], $filters['latitude'], $filters['longitude']])
                ->orderBy('distance_km');
        }

        return response()->json([
            'cities' => Pharmacy::query()->searchable()->whereNotNull('city')->distinct()->orderBy('city')->pluck('city'),
            'pharmacies' => $query->orderBy('name_en')->orderBy('id')->paginate(12)
                ->through(fn (Pharmacy $pharmacy) => [
                    ...$pharmacy->attributesToArray(),
                    'accepted_insurers' => $pharmacy->acceptedInsurers->pluck('name'),
                ]),
        ], headers: ['Cache-Control' => 'private, no-store']);
    }
}
