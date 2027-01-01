<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Models\InventoryItem;
use App\Rules\ImageUpload;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class OwnerInventoryPhotoController extends Controller
{
    public const DIRECTORY = 'owner-inventory-photos';

    public static function path(InventoryItem $item): string
    {
        return self::DIRECTORY.'/'.$item->id;
    }

    public function __invoke(Request $request, InventoryItem $inventoryItem): Response
    {
        $disk = Storage::disk('local');
        $path = self::path($inventoryItem);

        if ($request->isMethod('GET')) {
            abort_unless($disk->exists($path), 404);

            return $disk->response($path, headers: [
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        if ($request->isMethod('DELETE')) {
            abort_unless($disk->delete($path), 503, 'The photo could not be removed.');

            return response()->noContent();
        }

        $image = $request->validate([
            'image' => ['required', ...ImageUpload::RULES, 'max:1024', 'dimensions:max_width=6000,max_height=6000'],
        ])['image'];
        abort_unless($disk->put($path, $image->get()), 503, 'The photo could not be saved.');

        return response()->noContent();
    }
}
