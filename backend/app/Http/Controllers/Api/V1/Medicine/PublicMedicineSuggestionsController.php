<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Support\PublicDirectoryCache;
use App\Models\Medicine;
use Illuminate\Http\JsonResponse;

final class PublicMedicineSuggestionsController extends Controller
{
    public function __invoke(PublicDirectoryCache $cache): JsonResponse
    {
        $rows = Medicine::query()->publicCatalog()->orderBy('id')
            ->toBase()->get(['id', 'name_en', 'name_ar', 'generic_name_en', 'generic_name_ar',
                'strength_text', 'pack_size', 'pack_unit', 'catalog_status', 'demo_photos', 'package_photo_path', 'package_photo_removed'])->all();
        $items = $cache->remember('medicines:'.(int) \App\Support\DemoMedicinePhotos::enabled(), $rows, 120, fn () => Medicine::hydrate($rows)
            ->map(fn (Medicine $medicine) => [
                'id' => $medicine->id,
                'pack_size' => $medicine->pack_size === null ? null : (float) $medicine->pack_size,
                'pack_unit' => $medicine->pack_unit,
                'en' => $medicine->name_en,
                'ar' => $medicine->name_ar,
                'generic' => [$medicine->generic_name_en, $medicine->generic_name_ar],
                'strength' => $medicine->strength_text,
                'photo' => $medicine->publicPackagePhotoUrl(),
            ])->all());

        return response()->json(['items' => $items]);
    }
}
