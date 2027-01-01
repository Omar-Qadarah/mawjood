<?php

namespace App\Http\Resources\Api\V1\Medicine;

use App\Models\Medicine;
use Illuminate\Support\Collection;

final class MedicineDetailsPresenter
{
    public function present(Medicine $item, Collection $packs): array
    {
        $ingredientDetails = fn (Medicine $pack) => $pack->ingredients->filter(fn ($ingredient) => $ingredient->activeIngredient !== null)
            ->map(fn ($ingredient) => $ingredient->activeIngredient->only(['name_ar', 'name_en'])
                + $ingredient->only(['strength_value', 'strength_unit', 'per_value', 'per_unit']))->values();

        return ['data' => [
            'id' => $item->id,
            'name_ar' => $item->name_ar,
            'name_en' => $item->name_en,
            'photo_url' => $item->publicPackagePhotoUrl(),
            'ingredients' => $ingredientDetails($item),
            'packs' => $packs->map(fn (Medicine $pack) => $pack->only(['id', 'strength_text', 'pack_size', 'pack_unit', 'dispensing_class', 'available',
                'generic_name_ar', 'generic_name_en', 'manufacturer_name', 'dosage_form', 'route', 'official_price', 'currency', 'official_price_effective_date',
            ])
                + ['guide' => $pack->guide?->forPackage($pack), 'photo_url' => $pack->publicPackagePhotoUrl(), 'ingredients' => $ingredientDetails($pack)]),
        ]];
    }
}
