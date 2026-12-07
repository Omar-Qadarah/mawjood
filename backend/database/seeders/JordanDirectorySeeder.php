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
            $this->seedPharmacies($directory['pharmacies']);

            $this->seedMedicines($directory['medicines']);
        });
    }

    public function importMedicinePackages(array $barcodes): void
    {
        $directory = json_decode(file_get_contents(__DIR__.'/data/jordan_directory.json'), true, flags: JSON_THROW_ON_ERROR);
        $medicines = array_filter($directory['medicines'], fn (array $entry) => in_array($entry['record']['barcode'], $barcodes, true));

        DB::transaction(fn () => $this->seedMedicines($medicines));
    }

    private function seedMedicines(array $medicines): void
    {
        foreach ($medicines as $entry) {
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
    }

    public function refreshVerifiedPharmacies(): void
    {
        $directory = json_decode(file_get_contents(__DIR__.'/data/jordan_directory.json'), true, flags: JSON_THROW_ON_ERROR);

        DB::transaction(fn () => $this->seedPharmacies($directory['pharmacies'], existingOnly: true), attempts: 3);
    }

    private function seedPharmacies(array $pharmacies, bool $existingOnly = false): void
    {
        $evidence = json_decode(file_get_contents(__DIR__.'/data/jordan_pharmacy_verification.json'), true, flags: JSON_THROW_ON_ERROR);
        foreach ($pharmacies as $entry) {
            $record = $entry['record'];
            $legacyNumber = $record['license_no'];
            $details = $evidence['pharmacies'][$legacyNumber] ?? [];
            $updates = $details['update'] ?? [];
            if ($existingOnly && $updates === [] && ! isset($details['photo'])) {
                continue;
            }

            $number = $updates['license_no'] ?? $legacyNumber;
            $matches = Pharmacy::whereIn('license_no', [$legacyNumber, $number])->lockForUpdate()->get();
            $pharmacy = $matches->first();
            if ($matches->count() > 1 || ($pharmacy && $pharmacy->license_no === $number && $number !== $legacyNumber
                && $pharmacy->name_en !== $record['name_en'])) {
                throw new \RuntimeException('Conflicting pharmacy records for JFDA number '.$number);
            }
            if ($existingOnly && $pharmacy === null) {
                continue;
            }

            $pharmacy ??= new Pharmacy();
            $pharmacy->fill($existingOnly ? $updates : array_replace($record, $updates));
            if (isset($details['photo'])) {
                DirectoryStorefrontPhoto::attach($pharmacy, $details['photo']);
            }
            if ($pharmacy->isDirty()) {
                $pharmacy->save();
            }
            DemoPharmacyOwner::ensure($pharmacy);
        }
    }
}
