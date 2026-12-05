<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Pharmacy\PharmacyResource;
use App\Models\Pharmacy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

class OwnerPharmacyPhotoController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy, string $photo): PharmacyResource
    {
        $disk = Storage::disk('local');
        $newPath = null;

        if ($request->isMethod('POST')) {
            $data = $request->validate([
                'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:max_width=6000,max_height=6000'],
            ]);
            $newPath = $disk->putFile('pharmacy-photos/'.$pharmacy->id, $data['image']);
            abort_if($newPath === false, 503, 'Could not store the pharmacy photo.');
        }

        try {
            [$updated, $previous] = DB::transaction(function () use ($pharmacy, $photo, $newPath): array {
                $locked = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
                $previous = $locked->photoPath($photo);
                $locked->forceFill([$photo.'_photo_path' => $newPath])->save();

                return [$locked, $previous];
            }, attempts: 3);
        } catch (Throwable $exception) {
            if ($newPath !== null) {
                $disk->delete($newPath);
            }

            throw $exception;
        }

        if ($previous !== null) {
            $disk->delete($previous);
        }

        return PharmacyResource::make($updated);
    }
}
