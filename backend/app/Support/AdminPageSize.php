<?php

namespace App\Support;

use Illuminate\Http\Request;

final class AdminPageSize
{
    public static function fromRequest(Request $request, int $default): int
    {
        $ownerList = $request->routeIs(
            'api.v1.pharmacy-operations.inventory-items.index',
            'api.v1.pharmacy-operations.reservations.index',
        ) && $request->input('view') !== 'week';

        $validated = $request->validate([
            'per_page' => ['sometimes', 'integer', $ownerList ? 'in:5,10,20,50,100,500' : 'in:5,10,20,50,100'],
        ]);

        return (int) ($validated['per_page'] ?? $default);
    }
}
