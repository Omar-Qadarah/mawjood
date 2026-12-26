<?php

namespace App\Http\Controllers\Customer;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Support\DirectoryPageSize;
use App\Support\PortalAccess;
use Illuminate\Database\Eloquent\Builder;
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
            'open_now' => ['sometimes', 'boolean'],
            'sort' => ['nullable', Rule::in(['asc', 'desc', 'open', 'rating', 'near'])],
            'include_map' => ['sometimes', 'boolean'],
            'ignore_saved_location' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', Rule::in([6, ...DirectoryPageSize::ACCEPTED])],
            'page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'latitude' => ['required_with:longitude', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['required_with:latitude', 'nullable', 'numeric', 'between:-180,180'],
        ]);
        $public = Pharmacy::query()->searchable();
        $query = (clone $public)
            ->select(['id', 'name_ar', 'name_en', 'governorate', 'city', 'address', 'latitude', 'longitude',
                'cover_photo_path', 'profile_photo_path', 'opening_hours'])
            ->when($filters['search'] ?? null, function (Builder $query, string $search) {
                foreach (preg_split('/\s+/u', trim($search), flags: PREG_SPLIT_NO_EMPTY) as $term) {
                    $query->where(fn (Builder $matches) => $matches->searchDirectory($term)->orWhere('address', 'like', '%'.$term.'%'));
                }
            })
            ->when($filters['governorate'] ?? null, fn ($query, $governorate) => $query->where('governorate', $governorate))
            ->when($filters['city'] ?? null, fn ($query, $city) => $query->where('city', $city));

        $language = $request->query('lang') === 'en' ? 'en' : 'ar';
        $now = now('Asia/Amman');
        $sort = $filters['sort'] ?? null;
        $user = $request->user();
        $saved = $user && PortalAccess::role($user) === 'customer' ? $user->savedAddress()->first() : null;
        $address = isset($filters['latitude'], $filters['longitude'])
            ? (object) ['latitude' => $filters['latitude'], 'longitude' => $filters['longitude']]
            : ($request->boolean('ignore_saved_location') ? null : $saved);

        if ($address !== null) {
            $query->selectRaw('12742 * ASIN(SQRT(LEAST(1, POWER(SIN(RADIANS(latitude - ?) / 2), 2)
                + COS(RADIANS(?)) * COS(RADIANS(latitude)) * POWER(SIN(RADIANS(longitude - ?) / 2), 2)))) AS distance_km',
                [$address->latitude, $address->latitude, $address->longitude]);
        }

        if ($request->boolean('open_now') || $sort === 'open') {
            $openIds = (clone $query)->select(['id', 'opening_hours'])->cursor()
                ->filter(fn (Pharmacy $pharmacy) => $pharmacy->isOpenAt($now) === true)->pluck('id')->all();
            if ($request->boolean('open_now')) {
                $query->whereIntegerInRaw('id', $openIds);
            } elseif ($openIds !== []) {
                $ids = implode(',', array_map('intval', $openIds));
                $query->orderByRaw("id in ($ids) desc");
            }
        }
        $query->withCustomerRating()->with('acceptedInsurers');
        if ($sort === 'rating') {
            $query->orderByDesc('average_score')->orderByDesc('rating_count');
        } elseif ($address !== null && ($sort === null || $sort === 'near')) {
            $query->orderBy('distance_km');
        }

        $direction = $sort === 'desc' ? 'desc' : 'asc';
        if ($language === 'ar') {
            $query->orderByRaw("COALESCE(NULLIF(name_ar, ''), name_en) $direction");
        } else {
            $query->orderBy('name_en', $direction);
        }
        $query->orderBy('id');
        $present = fn (Pharmacy $pharmacy) => [
            ...$pharmacy->only(['id', 'name_ar', 'name_en', 'city', 'governorate', 'address', 'latitude', 'longitude']),
            'distance_km' => $pharmacy->distance_km === null ? null : round((float) $pharmacy->distance_km, 1),
            'coordinates' => $pharmacy->latitude !== null && $pharmacy->longitude !== null
                ? [(float) $pharmacy->latitude, (float) $pharmacy->longitude] : null,
            'open_now' => $pharmacy->isOpenAt($now),
            'average_score' => $pharmacy->average_score === null ? null : round((float) $pharmacy->average_score, 1),
            'rating_count' => (int) $pharmacy->rating_count,
            'accepted_insurers' => $pharmacy->acceptedInsurers->map(fn ($company) => $company->displayName($language)),
            'insurance_companies' => $pharmacy->acceptedInsurers->map->only(['id', 'name', 'name_ar', 'name_en']),
            'cover_url' => $pharmacy->photoUrl('cover'),
            'photo_url' => $pharmacy->photoUrl('profile'),
            'profile_url' => route('customer.pharmacies.profile', [
                'pharmacy' => $pharmacy, 'lang' => $language,
            ], absolute: false),
        ];
        $cities = (clone $public)->whereNotNull('city')->where('city', '<>', '')
            ->when($filters['governorate'] ?? null, fn ($query, $governorate) => $query->where('governorate', $governorate))
            ->distinct()->orderBy('city')->pluck('city');

        return response()->json([
            'governorates' => (clone $public)->whereNotNull('governorate')->where('governorate', '<>', '')
                ->distinct()->orderBy('governorate')->pluck('governorate'),
            'cities' => $cities,
            'location' => [
                'saved_city' => $saved?->city,
                'source' => $address === null ? null : ($address === $saved ? 'saved' : 'temporary'),
            ],
            'per_page_options' => DirectoryPageSize::OPTIONS,
            'pharmacies' => (clone $query)->paginate($filters['per_page'] ?? DirectoryPageSize::DEFAULT_SIZE)->through($present),
        ] + ($request->boolean('include_map') ? ['map_points' => $query->get()->map($present)] : []),
            headers: ['Cache-Control' => 'private, no-store']);
    }
}
