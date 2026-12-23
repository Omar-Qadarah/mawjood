<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Models\Medicine;
use Illuminate\Http\JsonResponse;

final class PublicMedicineSuggestionsController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $items = Medicine::query()->publicCatalog()->orderBy('id')
            ->get(['id', 'name_en', 'name_ar', 'generic_name_en', 'generic_name_ar',
                'strength_text', 'catalog_status', 'demo_photos', 'package_photo_path', 'package_photo_removed'])
            ->map(fn (Medicine $medicine) => [
                'en' => $medicine->name_en,
                'ar' => $medicine->name_ar,
                'generic' => [$medicine->generic_name_en, $medicine->generic_name_ar],
                'strength' => $medicine->strength_text,
                'photo' => $medicine->publicPackagePhotoUrl(),
            ]);

        return response()->json(['items' => $items]);
    }
}
