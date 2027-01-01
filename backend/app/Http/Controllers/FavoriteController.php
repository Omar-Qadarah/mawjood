<?php

namespace App\Http\Controllers;

use App\Actions\Customer\UpdateFavorites;
use App\Queries\Customer\FavoriteCatalog;
use Illuminate\Http\Request;

final class FavoriteController
{
    public function __construct(
        private readonly FavoriteCatalog $catalog,
    ) {}

    public function index(Request $request)
    {
        $items = $this->catalog->items($request->user());

        return response()->json($items)->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, UpdateFavorites $update)
    {
        $data = $request->validate([
            'items' => 'required|array|min:1|max:100',
            'items.*.type' => 'required|in:medicine,pharmacy',
            'items.*.id' => 'required|integer|min:1',
            'remove' => 'sometimes|boolean',
            'import' => 'sometimes|boolean',
        ]);
        $update->execute($request->user(), $data, $request->boolean('remove'), $request->boolean('import'));

        return response()->noContent();
    }
}
