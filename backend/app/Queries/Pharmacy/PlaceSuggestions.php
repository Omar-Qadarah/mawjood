<?php

namespace App\Queries\Pharmacy;

use App\Models\Pharmacy;
use Illuminate\Support\Collection;

final class PlaceSuggestions
{
    public function forQuery(string $query, ?iterable $mapPlaces): Collection
    {
        $pattern = '%'.strtr($query, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';

        $regions = collect(config('jordan'))->filter(fn ($region, $name) => mb_stripos($name, $query) !== false)
            ->map(fn ($region, $name) => [
                'label' => $name,
                'latitude' => $region['center'][0],
                'longitude' => $region['center'][1],
            ])->values();

        $pharmacies = Pharmacy::query()->searchable()->whereNotNull('latitude')->whereNotNull('longitude')
            ->where(fn ($builder) => $builder->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("city LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("address LIKE ? ESCAPE '!'", [$pattern]))
            ->orderBy('name_en')->orderBy('id')->limit(8)->get()
            ->map(fn (Pharmacy $pharmacy) => [
                'label' => implode(', ', array_unique(array_filter([$pharmacy->name_en, $pharmacy->address, $pharmacy->city]))),
                'latitude' => (float) $pharmacy->latitude,
                'longitude' => (float) $pharmacy->longitude,
            ]);

        return collect($mapPlaces)->concat($regions)->concat($pharmacies)->unique('label')->take(8)->values();
    }
}
