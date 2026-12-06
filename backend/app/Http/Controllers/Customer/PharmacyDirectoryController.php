<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Support\PortalAccess;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PharmacyDirectoryController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'city' => ['nullable', 'string', 'max:100'],
            'governorate' => ['nullable', 'string', Rule::in(array_keys(config('jordan')))],
            'search' => ['nullable', 'string', 'max:100'],
            'include_map' => ['sometimes', 'boolean'],
            'ignore_saved_location' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', Rule::in([6, 12, 24])],
            'latitude' => ['required_with:longitude', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['required_with:latitude', 'nullable', 'numeric', 'between:-180,180'],
        ]);
        $query = Pharmacy::query()->searchable()
            ->select(['id', 'name_ar', 'name_en', 'city', 'address', 'latitude', 'longitude', 'cover_photo_path', 'profile_photo_path'])
            ->with('acceptedInsurers')
            ->searchDirectory($filters['search'] ?? null)
            ->when($filters['governorate'] ?? null, fn ($query, $governorate) => $query->where('governorate', $governorate))
            ->when($filters['city'] ?? null, fn ($query, $city) => $query->where('city', $city));

        $user = $request->user();
        $saved = $user && PortalAccess::role($user) === 'customer' ? $user->savedAddress()->first() : null;
        $address = isset($filters['latitude'], $filters['longitude'])
            ? (object) ['latitude' => $filters['latitude'], 'longitude' => $filters['longitude']]
            : ($request->boolean('ignore_saved_location') ? null : $saved);

        if ($address !== null) {
            $query->selectRaw('12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)
                + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2)))) AS distance_km',
                [$address->latitude, $address->latitude, $address->longitude])
                ->orderBy('distance_km');
        }

        $query->orderBy('name_en')->orderBy('id');
        $present = fn (Pharmacy $pharmacy) => [
            ...$pharmacy->attributesToArray(),
            'distance_km' => $pharmacy->distance_km === null ? null : round((float) $pharmacy->distance_km, 1),
            'coordinates' => $pharmacy->latitude !== null && $pharmacy->longitude !== null
                ? [(float) $pharmacy->latitude, (float) $pharmacy->longitude] : null,
            'open_now' => null,
            'accepted_insurers' => $pharmacy->acceptedInsurers->pluck('name'),
            'insurance_companies' => $pharmacy->acceptedInsurers->map->only(['id', 'name']),
            'cover_url' => $pharmacy->photoUrl('cover'),
            'photo_url' => $pharmacy->photoUrl('profile'),
            'profile_url' => route('customer.pharmacies.profile', [
                'pharmacy' => $pharmacy, 'lang' => $request->query('lang') === 'en' ? 'en' : 'ar',
            ], absolute: false),
        ];
        $cities = Pharmacy::query()->searchable()->whereNotNull('city')
            ->when($filters['governorate'] ?? null, fn ($query, $governorate) => $query->where('governorate', $governorate))
            ->distinct()->orderBy('city')->pluck('city');

        return response()->json([
            'cities' => $cities,
            'location' => [
                'saved_city' => $saved?->city,
                'source' => $address === null ? null : ($address === $saved ? 'saved' : 'temporary'),
            ],
            'pharmacies' => (clone $query)->paginate($filters['per_page'] ?? 12)->through($present),
        ] + ($request->boolean('include_map') ? ['map_points' => $query->get()->map($present)] : []),
            headers: ['Cache-Control' => 'private, no-store']);
    }
}
