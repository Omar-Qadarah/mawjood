<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PlaceSearchTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/places/search?';

    public function test_map_search_sends_only_the_query_and_language_as_customer_data(): void
    {
        $query = 'ضاحية الرشيد';
        Http::fake([config('services.photon.url').'*' => Http::response(['features' => [
            [
                'properties' => ['name' => $query, 'city' => 'عمان', 'countrycode' => 'JO'],
                'geometry' => ['coordinates' => [35.8792195, 32.0054073]],
            ],
            [
                'properties' => ['name' => 'Other country', 'countrycode' => 'PS'],
                'geometry' => ['coordinates' => [35.2, 31.9]],
            ],
        ]])]);

        $url = self::ENDPOINT.http_build_query(['q' => $query, 'lang' => 'ar', 'latitude' => 31.9, 'longitude' => 35.9]);
        $this->getJson($url)->assertOk()->assertJsonPath('map_available', true)->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.label', $query.', عمان')
            ->assertJsonPath('data.0.latitude', 32.0054073)
            ->assertJsonPath('data.0.longitude', 35.8792195);
        $this->getJson($url)->assertOk();

        Http::assertSentCount(1);
        Http::assertSent(function (Request $request) use ($query): bool {
            parse_str(parse_url($request->url(), PHP_URL_QUERY) ?? '', $parameters);

            return $request->hasHeader('Accept-Language', 'ar')
                && ! $request->hasHeader('Cookie') && ! $request->hasHeader('Authorization')
                && $parameters === ['q' => $query, 'countrycode' => 'JO', 'limit' => '8'];
        });
    }

    public function test_directory_places_remain_available_when_map_search_fails(): void
    {
        Http::fake([config('services.photon.url').'*' => Http::response([], 503)]);

        $this->getJson(self::ENDPOINT.'q=Amman&lang=en')->assertOk()
            ->assertJsonPath('map_available', false)->assertJsonPath('data.0.label', 'Amman');
        $this->getJson(self::ENDPOINT.'q=Amman&lang=invalid')->assertUnprocessable()
            ->assertJsonValidationErrors('lang');
        Http::assertSentCount(1);
    }
}
