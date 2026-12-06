<?php

namespace App\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

final class ReverseMapAddress
{
    public function lookup(float $latitude, float $longitude, string $language): ?array
    {
        $latitude = round($latitude, 5);
        $longitude = round($longitude, 5);
        $url = config('services.photon.reverse_url');
        $key = 'map-address:'.hash('sha256', "$url|$language|$latitude|$longitude");

        return Cache::remember($key, now()->addHours(6), function () use ($url, $latitude, $longitude, $language) {
            try {
                $response = Http::acceptJson()->withHeaders(['Accept-Language' => $language])
                    ->connectTimeout(2)->timeout(4)->withoutRedirecting()->get($url, [
                        'lat' => $latitude, 'lon' => $longitude, 'limit' => 6, 'radius' => 2,
                    ]);
            } catch (ConnectionException) {
                return null;
            }

            $features = $response->json('features');
            if (! $response->successful() || ! is_array($features)) {
                return null;
            }

            foreach ($features as $feature) {
                $properties = data_get($feature, 'properties');
                $lat = data_get($feature, 'geometry.coordinates.1');
                $lon = data_get($feature, 'geometry.coordinates.0');
                if (data_get($properties, 'countrycode') !== 'JO' || ! is_numeric($lat) || ! is_numeric($lon)) {
                    continue;
                }

                $distance = 111000 * hypot($lat - $latitude, ($lon - $longitude) * cos(deg2rad($latitude)));
                $read = fn (string $field, int $max = 100) => $this->text($properties[$field] ?? null, $max);
                $type = $read('type');
                $city = $read('city') ?? ($type === 'city' ? $read('name') : null) ?? $read('locality');
                $street = $distance <= 150 ? ($read('street', 150) ?? ($type === 'street' ? $read('name', 150) : null)) : null;
                $building = $distance <= 25 ? $read('housenumber') : null;
                [$governorate, $directoryCity] = $this->directoryArea($read('state'), $city, $read('county'));

                return ['city' => $city, 'street' => $street, 'building' => $building,
                    'governorate' => $governorate, 'directory_city' => $directoryCity];
            }

            return [];
        });
    }

    private function text(mixed $value, int $length): ?string
    {
        return (is_string($value) || is_int($value)) && trim((string) $value) !== ''
            ? Str::substr(trim((string) $value), 0, $length)
            : null;
    }

    private function directoryArea(?string $state, ?string $city, ?string $county): array
    {
        $normalize = static function (?string $value): string {
            $value = Str::ascii(mb_strtolower($value ?? ''));
            $value = preg_replace('/^(?:al|at|az)[ -]+|\s+(?:governorate|sub[ -]district|district)$/', '', $value);

            return preg_replace('/([a-z])\1+/', '$1', preg_replace('/[^a-z]/', '', $value));
        };
        $regions = config('jordan');
        $stateKey = $normalize($state);
        $governorate = collect(array_keys($regions))->first(fn ($name) => $normalize($name) === $stateKey);
        $cityKey = $normalize($city);
        $countyKey = $normalize($county);
        $options = $governorate ? [$governorate => $regions[$governorate]] : $regions;
        foreach ($options as $region => $details) {
            foreach ($details['cities'] as $name) {
                if ($normalize($name) === $cityKey) {
                    return [$region, $name];
                }
            }
        }
        if ($cityKey === '' && $countyKey !== '' && $governorate) {
            foreach ($regions[$governorate]['cities'] as $name) {
                if ($normalize($name) === $countyKey) {
                    return [$governorate, $name];
                }
            }
        }

        return [$governorate, null];
    }
}
