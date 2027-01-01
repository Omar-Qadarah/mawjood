<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Medicine\MedicineDetailsPresenter;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;

class PublicMedicineDetailsController extends Controller
{
    public function __invoke(int $medicine, MedicineDetailsPresenter $presenter): JsonResponse
    {
        $item = Medicine::query()->publicCatalog()->with('ingredients.activeIngredient')->findOrFail($medicine);
        $ingredientIds = fn (Medicine $pack) => $pack->ingredients->pluck('active_ingredient_id')->unique()->sort()->values()->all();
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

        return response()->json($presenter->present($item, $packs))->header('Cache-Control', 'no-store');
    }
}
