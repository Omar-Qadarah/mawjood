<?php

namespace App\Support;

use Illuminate\Http\Request;

final class AdminPageSize
{
    public static function fromRequest(Request $request, int $default): int
    {
        $validated = $request->validate([
            'per_page' => ['sometimes', 'integer', 'in:5,10,20,50,100'],
        ]);

        return (int) ($validated['per_page'] ?? $default);
    }
}
