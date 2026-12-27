<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Models\Medicine;
use Illuminate\Http\JsonResponse;

class RelatedMedicinesController extends Controller
{
    public function __invoke(int $medicine): JsonResponse
    {
        $item = Medicine::publicCatalog()->with('ingredients')->findOrFail($medicine);
        $date = today('Asia/Amman')->toDateString();
        $query = Medicine::publicCatalog()->where('name_en', '!=', $item->name_en)
            ->where($item->only(['dosage_form', 'route', 'dispensing_class']))
            ->whereHas('inventoryItems', fn ($q) => $q->publicStock($date))
            ->has('ingredients', '=', $item->ingredients->count());

        foreach ($item->ingredients as $ingredient) {
            $query->whereHas('ingredients', function ($q) use ($ingredient, $item) {
                $q->where($ingredient->only(['active_ingredient_id', 'strength_value', 'strength_unit']));
                $per = $ingredient->only(['per_value', 'per_unit']);
                if ($item->dosage_form === 'tablet' && (
                    ($ingredient->per_value === null && $ingredient->per_unit === null)
                    || ($ingredient->per_value === '1.0000' && $ingredient->per_unit === 'tablet')
                )) {
                    $q->where(fn ($unit) => $unit->where(['per_value' => null, 'per_unit' => null])
                        ->orWhere(fn ($tablet) => $tablet->where('per_value', 1)->where('per_unit', 'tablet')));
                } else {
                    $q->where($per);
                }
            });
        }

        // Do not suggest modified-release formulations as immediate-release equivalents.
        $modified = '/\b(XR|SR|ER|CR|MR|XL|LA|retard|extended|prolonged|modified)\b/i';
        $rows = $item->ingredients->isEmpty() || $item->ingredients->contains(fn ($row) => ! $row->strength_unit || (float) $row->strength_value <= 0)
            || preg_match($modified, $item->name_en)
            ? collect()
            : $query->orderBy('name_en')->orderBy('id')->get()
                ->reject(fn (Medicine $pack) => preg_match($modified, $pack->name_en))->values();

        return response()->json(['data' => $rows->map(fn (Medicine $pack) =>
            $pack->only(['id', 'name_ar', 'name_en', 'generic_name_ar', 'generic_name_en', 'strength_text', 'pack_size', 'pack_unit'])
            + ['photo_url' => $pack->publicPackagePhotoUrl()])])->header('Cache-Control', 'no-store');
    }
}
