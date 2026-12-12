<?php

namespace App\Actions\Pharmacy;

use App\Models\Pharmacy;

class PharmacyReviewData
{
    public const PHOTOS = ['profile_photo_path', 'cover_photo_path'];

    public const FIELDS = [
        'name_ar', 'name_en', 'license_no', 'phone', 'email', 'address',
        'governorate', 'city', 'latitude', 'longitude', 'opening_hours',
    ];

    public static function snapshot(Pharmacy $pharmacy): array
    {
        $data = [];
        foreach (self::FIELDS as $field) {
            $data[$field] = $pharmacy->{$field};
        }
        $data['insurer_ids'] = $pharmacy->acceptedInsurers()->pluck('insurance_companies.id')
            ->map(fn ($id) => (int) $id)->sort()->values()->all();

        return $data + $pharmacy->only(self::PHOTOS);
    }

    public static function proposed(Pharmacy $pharmacy, array $changes): array
    {
        $copy = clone $pharmacy;
        $copy->fill(array_intersect_key($changes, array_flip(self::FIELDS)));
        $proposed = self::snapshot($copy);
        if (array_key_exists('insurer_ids', $changes)) {
            $proposed['insurer_ids'] = collect($changes['insurer_ids'])->map(fn ($id) => (int) $id)->sort()->values()->all();
        }

        return array_replace($proposed, array_intersect_key($changes, array_flip(self::PHOTOS)));
    }
}
