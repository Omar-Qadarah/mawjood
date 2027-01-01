<?php

namespace App\Support;

use App\Actions\Pharmacy\PharmacyReviewData;
use App\Models\InsuranceCompany;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Models\ReviewRequest;
use App\Models\User;

final class AuditFieldPolicy
{
    public const PHOTOS = ['profile_photo', 'cover_photo', 'package_photo'];

    public static function fields(string $type): array
    {
        return match ($type) {
            Pharmacy::class => [...PharmacyReviewData::FIELDS, 'status', 'insurers', 'profile_photo', 'cover_photo'],
            Medicine::class => ['name_ar', 'name_en', 'generic_name_ar', 'generic_name_en', 'brand_name', 'manufacturer_name',
                'dosage_form', 'route', 'strength_text', 'pack_size', 'pack_unit', 'dispensing_class', 'catalog_status',
                'barcode', 'jfda_registration_no', 'registration_status', 'registration_expiry', 'official_price',
                'currency', 'official_price_effective_date', 'ingredients', 'package_photo'],
            InsuranceCompany::class => ['name', 'name_ar', 'name_en', 'is_active'],
            User::class => ['name', 'email', 'is_active', 'identity_state'],
            Reservation::class => ['status', 'decline_reason_code'],
            ReviewRequest::class => ['status', 'type', 'pharmacy_id', 'insurance_company_id', 'rejection_reason'],
            default => [],
        };
    }

    public static function displayValue(string $key, mixed $value): mixed
    {
        if (in_array($key, self::PHOTOS, true)) {
            return in_array($value, ['attached', 'replaced'], true) ? $value : null;
        }
        if ($key === 'email' && is_string($value) && str_contains($value, '@') && ! str_contains($value, '***')) {
            return self::maskEmail($value);
        }
        if (! is_array($value)) {
            return $value;
        }

        $fields = match ($key) {
            'opening_hours' => ['day', 'opens_at', 'closes_at', 'date'],
            'ingredients' => ['id', 'name_ar', 'name_en', 'strength_value', 'strength_unit', 'per_value', 'per_unit'],
            'insurers' => ['id', 'name', 'name_ar', 'name_en'],
            default => [],
        };

        $entries = array_map(fn (array $entry) => array_intersect_key($entry, array_flip($fields)), array_filter($value, 'is_array'));

        return array_values(array_filter($entries)) ?: null;
    }

    public static function maskEmail(string $email): string
    {
        $at = strrpos($email, '@');

        if ($at === false) {
            return '***';
        }

        $local = substr($email, 0, $at);
        $prefix = mb_substr($local, 0, max(0, min(2, mb_strlen($local) - 1)));

        return $prefix.'***'.substr($email, $at);
    }
}
