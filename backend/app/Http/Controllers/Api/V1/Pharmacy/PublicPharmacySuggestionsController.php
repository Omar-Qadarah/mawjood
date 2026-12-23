<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;

final class PublicPharmacySuggestionsController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $now = now('Asia/Amman');
        $items = Pharmacy::query()->searchable()->orderBy('id')
            ->get(['id', 'name_ar', 'name_en', 'city', 'governorate', 'address',
                'opening_hours', 'cover_photo_path', 'profile_photo_path'])
            ->map(fn (Pharmacy $pharmacy) => [
                'ar' => $pharmacy->name_ar,
                'en' => $pharmacy->name_en,
                'city' => $pharmacy->city,
                'region' => $pharmacy->governorate,
                'address' => $pharmacy->address,
                'open' => $pharmacy->isOpenAt($now) === true,
                'photo' => $pharmacy->photoUrl('cover') ?: $pharmacy->photoUrl('profile'),
            ]);

        return response()->json(['items' => $items], 200, [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
}
