<?php

namespace Database\Seeders;

use App\Enums\PharmacyStatus;
use App\Models\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class MawjoodVerifiedPharmacySeeder extends Seeder
{
    private const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new RuntimeException('Run this pharmacy directory import on a local demo database.');
        }

        $file = __DIR__.'/data/verified_pharmacies.json';
        $directory = json_decode(file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);

        DB::transaction(function () use ($directory): void {
            foreach ($directory['pharmacies'] as $record) {
                $pharmacy = Pharmacy::query()->where('license_no', $record['number'])->lockForUpdate()->first();
                if ($pharmacy !== null && $pharmacy->name_en !== $record['name_en']) {
                    throw new RuntimeException('JFDA pharmacy number '.$record['number'].' is in use by another record.');
                }

                if ($pharmacy === null) {
                    $pharmacy = new Pharmacy(['license_no' => $record['number']]);
                    $pharmacy->status = PharmacyStatus::Active;
                }

                $pharmacy->fill([
                    'name_en' => $record['name_en'],
                    'name_ar' => $record['name_ar'],
                    'address' => $record['address'],
                    'city' => 'Amman',
                    'governorate' => 'Amman',
                    'latitude' => $record['coordinates'][0],
                    'longitude' => $record['coordinates'][1],
                    'phone' => $record['phone'],
                    'email' => $record['email'],
                    'opening_hours' => $this->weeklySlots($record['hours']),
                ]);

                if (isset($record['photo'])) {
                    DirectoryStorefrontPhoto::attach($pharmacy, $record['photo']);
                }

                if ($pharmacy->isDirty()) {
                    $pharmacy->save();
                }
                DemoPharmacyOwner::ensure($pharmacy);
            }
        }, attempts: 3);
    }

    private function weeklySlots(array $hours): array
    {
        $slots = [];
        foreach (self::DAYS as $index => $day) {
            $previous = self::DAYS[($index + 6) % 7];
            [$previousOpen, $previousClose] = $hours[$previous] ?? $hours['daily'];
            if ($previousClose < $previousOpen && $previousClose !== '00:00') {
                $slots[] = ['day' => $day, 'opens_at' => '00:00', 'closes_at' => $previousClose];
            }

            [$opens, $closes] = $hours[$day] ?? $hours['daily'];
            $slots[] = ['day' => $day, 'opens_at' => $opens, 'closes_at' => $closes < $opens ? '24:00' : $closes];
        }

        return $slots;
    }
}
