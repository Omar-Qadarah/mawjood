<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Queries\Pharmacy\PlaceSuggestions;
use App\Support\MapPlaceSearch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PlaceSearchController
{
    public function __invoke(Request $request, MapPlaceSearch $map, PlaceSuggestions $suggestions): JsonResponse
    {
        $filters = $request->validate(['q' => 'required|string|min:2|max:100', 'lang' => 'sometimes|in:ar,en']);
        $query = $filters['q'];
        $mapPlaces = $map->search($query, $filters['lang'] ?? 'en');

        return response()->json([
            'data' => $suggestions->forQuery($query, $mapPlaces),
            'map_available' => $mapPlaces !== null,
        ], headers: ['Cache-Control' => 'no-store']);
    }
}
