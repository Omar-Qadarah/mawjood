<?php

namespace App\Support;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

final class ReservationPricing
{
    public const FEE_RATE = 5;

    public static function quote(Collection $items, array $quantities): array
    {
        $currencies = $items->map(fn ($item) => strtoupper($item->medicine->currency))->unique();
        if ($currencies->count() !== 1) {
            throw ValidationException::withMessages(['items' => 'Choose items with the same currency.']);
        }

        $subtotal = BigDecimal::of('0.000');
        foreach ($items as $item) {
            $subtotal = $subtotal->plus(BigDecimal::of($item->selling_price)->multipliedBy($quantities[$item->id]));
        }
        $fee = $subtotal->multipliedBy(self::FEE_RATE)->dividedBy(100, 3, RoundingMode::HalfUp);

        return self::breakdown((string) $subtotal, (string) $fee, $currencies->first());
    }

    public static function breakdown(string $subtotal, string $fee, string $currency): array
    {
        return [
            'currency' => $currency,
            'subtotal' => $subtotal,
            'service_fee' => $fee,
            'total' => (string) BigDecimal::of($subtotal)->plus($fee),
        ];
    }
}

