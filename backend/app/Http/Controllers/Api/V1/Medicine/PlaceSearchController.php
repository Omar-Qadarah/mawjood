<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Models\Pharmacy;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlaceSearchController
{
    public function __invoke(Request $request): JsonResponse
    {
        $query = $request->validate(['q' => 'required|string|min:2|max:100'])['q'];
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

        return response()->json(['data' => $regions->concat($pharmacies)->unique('label')->take(8)->values()],
            headers: ['Cache-Control' => 'no-store']);
    }
}
