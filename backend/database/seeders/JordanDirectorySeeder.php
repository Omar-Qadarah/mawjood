<?php

namespace Database\Seeders;

use App\Models\ActiveIngredient;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class JordanDirectorySeeder extends Seeder
{
    public function run(): void
    {
        $directory = json_decode(
            file_get_contents(__DIR__.'/data/jordan_directory.json'),
            true,
            flags: JSON_THROW_ON_ERROR,
        );

        DB::transaction(function () use ($directory): void {
            foreach ($directory['pharmacies'] as $entry) {
                $record = $entry['record'];

                Pharmacy::updateOrCreate(
                    Arr::only($record, ['license_no']),
                    $record,
                );
            }

            foreach ($directory['medicines'] as $entry) {
                $record = $entry['record'];
                $record['search_normalized'] = Str::lower(implode(' ', array_filter(Arr::only(
                    $record,
                    ['name_en', 'name_ar', 'generic_name_en', 'generic_name_ar', 'strength_text', 'barcode'],
                ))));

                $medicine = Medicine::updateOrCreate(
                    Arr::only($record, ['name_en', 'strength_text', 'pack_size', 'pack_unit']),
                    $record,
                );

                foreach ($entry['ingredients'] as $ingredient) {
                    $activeIngredient = ActiveIngredient::firstOrCreate(
                        Arr::only($ingredient, ['name_en']),
                        Arr::only($ingredient, ['name_ar']),
                    );

                    $medicine->ingredients()->updateOrCreate(
                        ['active_ingredient_id' => $activeIngredient->id],
                        Arr::only($ingredient, ['strength_value', 'strength_unit', 'per_value', 'per_unit']),
                    );
                }
            }
        });
    }
}
