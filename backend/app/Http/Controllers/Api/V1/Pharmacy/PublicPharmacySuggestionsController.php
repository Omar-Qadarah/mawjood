<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\PublicDirectoryCache;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;

final class PublicPharmacySuggestionsController extends Controller
{
    public function __invoke(PublicDirectoryCache $cache): JsonResponse
    {
        $now = now('Asia/Amman');
        $rows = Pharmacy::query()->searchable()->orderBy('id')
            ->toBase()->get(['id', 'name_ar', 'name_en', 'city', 'governorate', 'address',
                'opening_hours', 'cover_photo_path', 'profile_photo_path'])->all();
        $items = $cache->remember('pharmacies:'.$now->format('YmdHi'), $rows, 60, fn () => Pharmacy::hydrate($rows)
            ->map(fn (Pharmacy $pharmacy) => [
                'ar' => $pharmacy->name_ar,
                'en' => $pharmacy->name_en,
                'city' => $pharmacy->city,
                'region' => $pharmacy->governorate,
                'address' => $pharmacy->address,
                'open' => $pharmacy->isOpenAt($now) === true,
                'photo' => $pharmacy->photoUrl('cover') ?: $pharmacy->photoUrl('profile'),
            ])->all());

        return response()->json(['items' => $items], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
