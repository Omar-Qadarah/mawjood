<?php

namespace App\Http\Requests\Api\V1\Medicine;

use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class PharmacySearchFilters
{
    public function pharmacyFilters(Request $request): array
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'medicine_id' => ['nullable', 'integer', 'min:1'],
            'governorate' => ['nullable', 'string', Rule::in(array_keys(config('jordan')))],
            'city' => ['nullable', 'string', 'max:100'],
            'radius' => ['nullable', 'string', Rule::in([2, 5, 10, 20, 'all'])],
            'browse_pharmacies' => ['sometimes', 'boolean'],
            'ignore_saved_location' => ['sometimes', 'boolean'],
            'open_now' => ['sometimes', 'boolean'],
            'in_stock' => ['sometimes', 'boolean'],
            'include_map' => ['sometimes', 'boolean'],
            'map_only' => ['sometimes', 'boolean'],
            'matches' => ['sometimes', Rule::in(['include', 'only']),
                Rule::prohibitedIf($request->filled('medicine_id') || $request->boolean('map_only') || ! $request->filled('search'))],
            'matches_per_page' => ['sometimes', 'integer', 'min:1', 'max:200', 'prohibited_unless:matches,only'],
            'matches_page' => ['sometimes', 'integer', 'min:1', 'max:1000000'],
            'sort' => ['nullable', Rule::in(['distance', 'rating'])],
            'latitude' => ['required_with:longitude', 'numeric', 'between:29,33.5'],
            'longitude' => ['required_with:latitude', 'numeric', 'between:34.9,39.4'],
            'no_insurance' => ['sometimes', 'boolean'],
            'insurer_id' => ['nullable', 'integer', Rule::prohibitedIf($request->boolean('no_insurance')),
                Rule::exists('insurance_companies', 'id')->where('is_active', true)],
            'page' => ['sometimes', 'integer', 'min:1'],
            'per_page' => ['sometimes', 'integer', Rule::in([6, 9, 12, 24])],
        ]);

        return [$filters, $request->boolean('in_stock', true), $request->boolean('no_insurance')];
    }
}
