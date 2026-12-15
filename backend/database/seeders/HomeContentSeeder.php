<?php

namespace Database\Seeders;

use App\Models\Governorate;
use App\Support\GovernoratePhoto;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class HomeContentSeeder extends Seeder
{
    private const ARABIC_NAMES = [
        'Amman' => 'عمّان', 'Irbid' => 'إربد', 'Zarqa' => 'الزرقاء', 'Mafraq' => 'المفرق',
        'Ajloun' => 'عجلون', 'Jerash' => 'جرش', 'Madaba' => 'مادبا', 'Balqa' => 'البلقاء',
        'Karak' => 'الكرك', 'Tafileh' => 'الطفيلة', 'Maan' => 'معان', 'Aqaba' => 'العقبة',
    ];

    // Viewports taken from the approved home preview, independent of pharmacy pins.
    private const HOME_CITIES = [
        'Amman' => [1, [31.9769, 35.8998], [31.9758, 35.89735, 31.9775, 35.9024]],
        'Irbid' => [5, [32.5554, 35.8509], [32.5544, 35.84825, 32.5562, 35.8535]],
        'Aqaba' => [4, [29.5319, 35.007], [29.5309, 35.00435, 29.5327, 35.00965]],
        'Maan' => [2, [30.1944, 35.7345], [30.1933, 35.73185, 30.195, 35.7371]],
        'Zarqa' => [3, [32.0624, 36.0877], [32.0613, 36.0851, 32.063, 36.0903]],
    ];

    private const SUPERSEDED_PHOTOS = [
        'Amman' => '16082d078b95c5fc4a53cfa26f440965dceea52541e042315145475728b6e877',
        'Aqaba' => '29d122fe0afdf1611caba7951ce0765bcfe3fb5d778b151f64d3abd59266cf77',
        'Irbid' => '57b46fc98eb1ecf9b345d3990a3079d666ed3b7da7380fe81dd14a5c8ab9a75e',
        'Maan' => '779a0decc7e26c8fc1e02d46d76666324da1facaf02ce7a576610f3f473b3a6c',
        'Tafileh' => 'fd923d620ea324072dfb083c64f5c2b071c7329f24b0cfba395ac1155e90b829',
        'Zarqa' => '71545b603bf3f3c798f4934628d2b4a468678b0b01c304acae77a36b28c0b7cd',
    ];

    public function run(): void
    {
        $directory = __DIR__.'/data/governorate-pharmacies';
        $manifest = json_decode(file_get_contents($directory.'/credits.json'), true, flags: JSON_THROW_ON_ERROR);
        $gallery = array_column($manifest, null, 'code');
        if (array_diff_key(self::ARABIC_NAMES, $gallery) || count($manifest) !== count(self::ARABIC_NAMES)) {
            throw new RuntimeException('Each governorate must have a photo in the gallery manifest.');
        }
        $order = array_flip(array_keys($gallery));

        DB::transaction(function () use ($directory, $gallery, $order): void {
            foreach (self::ARABIC_NAMES as $code => $arabic) {
                $frame = self::HOME_CITIES[$code] ?? null;
                [$latitude, $longitude] = $frame[1] ?? config("jordan.$code.center");
                $governorate = Governorate::firstOrCreate(['code' => $code], [
                    'name_ar' => $arabic,
                    'name_en' => $code === 'Maan' ? 'Ma’an' : $code,
                    'latitude' => $latitude,
                    'longitude' => $longitude,
                    'home_order' => $order[$code] + 1,
                    'tour_order' => $frame[0] ?? null,
                    'map_bounds' => $frame[2] ?? null,
                ]);

                if ($governorate->home_order === null) {
                    $governorate->home_order = $order[$code] + 1;
                }

                $fallbackPath = $directory.'/'.$code.'.jpg';
                $previousHashes = [self::SUPERSEDED_PHOTOS[$code] ?? null, ...$gallery[$code]['previous_sha256'], hash_file('sha256', $fallbackPath)];
                $isSuperseded = $governorate->photo_path !== null
                    && in_array(pathinfo($governorate->photo_path, PATHINFO_FILENAME), $previousHashes, true);
                $isPreviousDirectoryPhoto = ($governorate->photo_credit['source'] ?? null) === $gallery[$code]['pharmacy_photo']['source'];
                if (! GovernoratePhoto::valid($governorate->photo_path) || ! Storage::disk('local')->exists($governorate->photo_path) || $isSuperseded || $isPreviousDirectoryPhoto) {
                    $selection = $gallery[$code];
                    $pharmacy = Pharmacy::query()->searchable()->where('governorate', $code)
                        ->where('name_en', $selection['pharmacy_photo']['name_en'])->first();
                    $chosen = $pharmacy && empty($selection['pharmacy_photo']['street_view'])
                        ? $this->pharmacyPhoto($pharmacy, $selection['pharmacy_photo']['source']) : null;
                    if ($chosen === null) {
                        $photo = file_get_contents($fallbackPath);
                        if ($photo === false || (getimagesizefromstring($photo)['mime'] ?? null) !== 'image/jpeg') {
                            throw new RuntimeException("Unable to read governorate photo for $code.");
                        }
                        unset($selection['previous_sha256'], $selection['pharmacy_photo']);
                        $chosen = ['photo_type' => 'image/jpeg', 'photo_path' => GovernoratePhoto::store($photo), 'photo_credit' => $selection];
                    }
                    $governorate->forceFill($chosen + ['photo_pharmacy_id' => $pharmacy?->id]);
                }
                if ($governorate->isDirty()) {
                    $governorate->save();
                }
            }

            if (Medicine::query()->whereNotNull('home_featured_order')->exists()) {
                return;
            }

            foreach ([['Panadol', 500, 24], ['Cetirizine', 10, 10], ['Ibuprofen', 200, 24]] as $index => [$name, $strength, $pack]) {
                $medicine = Medicine::query()->publicCatalog()
                    ->where(fn ($query) => $query->where('name_en', 'like', $name.'%')->orWhere('generic_name_en', $name))
                    ->orderByRaw('CASE WHEN strength_text LIKE ? AND pack_size = ? THEN 0 ELSE 1 END', [$strength.'%', $pack])
                    ->orderByRaw('CASE WHEN name_en LIKE ? THEN 0 ELSE 1 END', [$name.'%'])
                    ->orderBy('id')->first();

                $medicine?->forceFill(['home_featured_order' => $index + 1])->save();
            }
        });
    }

    private function pharmacyPhoto(Pharmacy $pharmacy, string $source): ?array
    {
        $disk = Storage::disk('local');
        foreach (array_unique(array_filter([$pharmacy->photoPath('cover'), $pharmacy->photoPath('profile')])) as $path) {
            if (! str_starts_with($path, 'directory-pharmacy-photos/') || ! $disk->exists($path) || ! $disk->exists($path.'.json')) {
                continue;
            }
            $credit = $disk->json($path.'.json');
            if (($credit['source'] ?? null) !== $source || ! empty($credit['generated'])
                || (! empty($credit['demo_only']) && ! app()->isLocal())) {
                continue;
            }
            $photo = $disk->get($path);
            $type = is_string($photo) ? (getimagesizefromstring($photo)['mime'] ?? null) : null;
            if (! in_array($type, ['image/jpeg', 'image/png', 'image/webp'], true)) {
                continue;
            }
            $demoOnly = (bool) ($credit['demo_only'] ?? false);
            return ['photo_type' => $type, 'photo_path' => GovernoratePhoto::store($photo), 'photo_credit' => [
                'place_ar' => $pharmacy->name_ar,
                'place_en' => $pharmacy->name_en,
                'source' => $credit['source'],
                'author' => $credit['credit'] ?? '© Grab and KartaView Contributors',
                'author_url' => $credit['author_url'] ?? null,
                'license' => $demoOnly ? null : 'CC BY-SA 4.0',
                'license_url' => $demoOnly ? null : ($credit['license'] ?? 'https://creativecommons.org/licenses/by-sa/4.0/'),
                'demo_only' => $demoOnly,
                'generated' => false,
            ]];
        }
        return null;
    }
}

