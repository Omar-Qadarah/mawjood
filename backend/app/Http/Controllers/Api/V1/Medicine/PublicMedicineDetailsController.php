<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

class PublicMedicineDetailsController extends Controller
{
    public function __invoke(int $medicine): JsonResponse
    {
        $item = Medicine::query()->publicCatalog()->with('ingredients.activeIngredient')->findOrFail($medicine);
        $ingredientIds = fn (Medicine $pack) => $pack->ingredients->pluck('active_ingredient_id')->unique()->sort()->values()->all();
        $ingredientDetails = fn (Medicine $pack) => $pack->ingredients->filter(fn ($ingredient) => $ingredient->activeIngredient !== null)
            ->map(fn ($ingredient) => $ingredient->activeIngredient->only(['name_ar', 'name_en'])
                + $ingredient->only(['strength_value', 'strength_unit', 'per_value', 'per_unit']))->values();
        $ingredients = $ingredientIds($item);
        $date = today('Asia/Amman')->toDateString();
        $packs = Medicine::query()->publicCatalog()
            ->where('name_en', $item->name_en)
            ->where('name_ar', $item->name_ar)
            ->where('dosage_form', $item->dosage_form)
            ->with(['ingredients.activeIngredient', 'guide'])
            ->withExists(['inventoryItems as available' => fn (Builder $items) => $items->publicStock($date)])
            ->orderBy('strength_text')->orderBy('pack_size')->orderBy('id')->get()
            ->filter(fn (Medicine $pack) => $ingredientIds($pack) === $ingredients)->values();

        return response()->json(['data' => [
            'id' => $item->id,
            'name_ar' => $item->name_ar,
            'name_en' => $item->name_en,
            'photo_url' => $item->publicPackagePhotoUrl(),
            'ingredients' => $ingredientDetails($item),
            'packs' => $packs->map(fn (Medicine $pack) => $pack->only(['id', 'strength_text', 'pack_size', 'pack_unit', 'dispensing_class', 'available',
                'generic_name_ar', 'generic_name_en', 'manufacturer_name', 'dosage_form', 'route', 'official_price', 'currency', 'official_price_effective_date',
            ])
                + ['guide' => $pack->guide?->forPackage($pack), 'photo_url' => $pack->publicPackagePhotoUrl(), 'ingredients' => $ingredientDetails($pack)]),
        ]])->header('Cache-Control', 'no-store');
    }
}
