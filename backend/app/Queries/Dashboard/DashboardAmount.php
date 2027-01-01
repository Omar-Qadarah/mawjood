<?php

namespace App\Queries\Dashboard;

final class DashboardAmount
{
    public static function format(string|int|float|null $value): string
    {
        if ($value === null) {
            return '0.000';
        }

        // MariaDB's DECIMAL SUM is already exact. Pad its decimal string without a float cast.
        [$whole, $fraction] = array_pad(explode('.', (string) $value, 2), 2, '');

        return $whole.'.'.str_pad(substr($fraction, 0, 3), 3, '0');
    }
}
