<?php

namespace App\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

final class MapPlaceSearch
{
    public function search(string $query, string $language): ?array
    {
        $url = config('services.photon.url');
        $key = 'map-places:'.hash('sha256', $url.'|'.$language.'|'.mb_strtolower($query));

        return Cache::remember($key, now()->addHours(6), function () use ($url, $query, $language) {
            try {
                $response = Http::acceptJson()->withHeaders(['Accept-Language' => $language])
                    ->connectTimeout(2)->timeout(4)->withoutRedirecting()->get($url, [
                        'q' => $query,
                        'countrycode' => 'JO',
                        'limit' => 8,
                    ]);
            } catch (ConnectionException) {
                return null;
            }

            $features = $response->json('features');
            if (! $response->successful() || ! is_array($features)) {
                return null;
            }

            return collect($features)->map(function ($feature) {
                $properties = data_get($feature, 'properties');
                $longitude = data_get($feature, 'geometry.coordinates.0');
                $latitude = data_get($feature, 'geometry.coordinates.1');
                if (data_get($properties, 'countrycode') !== 'JO' || ! is_numeric($latitude) || ! is_numeric($longitude)
                    || $latitude < 29 || $latitude > 33.5 || $longitude < 34.9 || $longitude > 39.4) {
                    return null;
                }

                $parts = collect(['name', 'street', 'district', 'city', 'state'])
                    ->map(fn ($field) => data_get($properties, $field))
                    ->filter(fn ($part) => is_string($part) && trim($part) !== '')
                    ->map(fn ($part) => trim($part))->unique();
                if ($parts->isEmpty()) {
                    return null;
                }

                return ['label' => $parts->implode(', '), 'latitude' => (float) $latitude, 'longitude' => (float) $longitude];
            })->filter()->unique('label')->values()->all();
        });
    }
}
