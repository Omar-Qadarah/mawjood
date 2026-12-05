<?php

namespace Database\Seeders;

use App\Enums\PharmacyStatus;
use App\Models\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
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
                    $this->addPhoto($pharmacy, $record['photo']);
                }

                if ($pharmacy->isDirty()) {
                    $pharmacy->save();
                }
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

    private function addPhoto(Pharmacy $pharmacy, array $photo): void
    {
        $source = __DIR__.'/data/verified-pharmacy-photos/'.$photo['file'];
        $bytes = file_get_contents($source);
        if ($bytes === false || (getimagesizefromstring($bytes)['mime'] ?? null) !== 'image/jpeg') {
            throw new RuntimeException('The storefront photo is missing or invalid: '.$source);
        }

        $directory = 'directory-pharmacy-photos/';
        $path = $directory.hash('sha256', $bytes).'.jpg';
        $disk = Storage::disk('local');
        $credit = json_encode(['source' => $photo['source'], 'focus' => $photo['focus']], JSON_THROW_ON_ERROR);
        if ((! $disk->exists($path) && ! $disk->put($path, $bytes))
            || (! $disk->exists($path.'.json') && ! $disk->put($path.'.json', $credit))) {
            throw new RuntimeException('Could not store the pharmacy storefront photo and credit.');
        }

        foreach (['cover_photo_path', 'profile_photo_path'] as $field) {
            if ($pharmacy->{$field} === null || str_starts_with($pharmacy->{$field}, $directory)) {
                $pharmacy->{$field} = $path;
            }
        }
    }
}
