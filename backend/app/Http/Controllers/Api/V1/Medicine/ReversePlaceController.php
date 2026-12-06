<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Support\ReverseMapAddress;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReversePlaceController
{
    public function __invoke(Request $request, ReverseMapAddress $map): JsonResponse
    {
        $position = $request->validate([
            'latitude' => 'required|numeric|between:29,33.5',
            'longitude' => 'required|numeric|between:34.9,39.4',
            'lang' => 'sometimes|in:ar,en',
        ]);

        $address = $map->lookup((float) $position['latitude'], (float) $position['longitude'], $position['lang'] ?? 'en');

        return response()->json(['data' => $address], $address === null ? 503 : 200,
            ['Cache-Control' => 'private, no-store']);
    }
}
