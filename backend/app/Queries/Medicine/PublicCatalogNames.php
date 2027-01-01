<?php

namespace App\Queries\Medicine;

use App\Models\ActiveIngredient;
use App\Models\Medicine;
use Illuminate\Support\LazyCollection;

final class PublicCatalogNames
{
    private const FORM = 'tablets?|tabs?|capsules?|caps?|suspension|syrup|cream|gel|drops?|[اأإآ]قراص|قرص|كبسولات?|كبسول[ةه]|شراب|كريم|معلق(?:\s+فموي)?|مرهم|جل|شامبو|بخاخ(?:\s+(?:للاستنشاق|[أا]نفي(?:\s+محدد\s+الجرع[ةه])?))?';

    public function candidates(): LazyCollection
    {
        $medicines = Medicine::query()->publicCatalog()
            ->select('name_en', 'name_ar', 'brand_name', 'generic_name_en', 'generic_name_ar', 'barcode', 'jfda_registration_no')
            ->cursor()->flatMap(fn (Medicine $medicine) => [
                $medicine->name_en, $medicine->name_ar, $medicine->brand_name,
                $medicine->generic_name_en, $medicine->generic_name_ar, $medicine->barcode, $medicine->jfda_registration_no,
            ]);
        $ingredients = ActiveIngredient::query()
            ->whereHas('medicineIngredients.medicine', fn ($query) => $query->publicCatalog())
            ->select('name_en', 'name_ar')->cursor()->flatMap(fn (ActiveIngredient $ingredient) => [$ingredient->name_en, $ingredient->name_ar]);

        return $medicines->concat($ingredients)->filter()->flatMap(function (string $name): array {
            $name = trim($name);
            $form = self::FORM;
            $withoutForm = preg_replace("/\\A(?:$form)\\s+|\\s+(?:$form)\\.?\\z/iu", '', $name);

            return $withoutForm === $name ? [$name] : [$name, $withoutForm];
        });
    }
}
