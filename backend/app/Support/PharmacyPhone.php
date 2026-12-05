<?php

namespace App\Support;

final class PharmacyPhone
{
    public const PATTERN = '/^\+962(?:7[0-9]{8}|[2356][0-9]{7})$/D';

    public static function normalize(string $phone): ?string
    {
        $phone = preg_replace('/[\s().-]+/u', '', $phone);

        if ($phone === null || $phone === '') {
            return null;
        }

        if (str_starts_with($phone, '00962')) {
            return '+962'.substr($phone, 5);
        }
        if (str_starts_with($phone, '0')) {
            return '+962'.substr($phone, 1);
        }

        return str_starts_with($phone, '962') ? '+'.$phone : $phone;
    }
}
