<?php

namespace App\Actions\Pharmacy;

use App\Rules\ImageUpload;
use Closure;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Throwable;

class StagePharmacyReviewPhotos
{
    public static function rules(): array
    {
        $image = ['sometimes', 'required', ...ImageUpload::RULES, 'max:5120', 'dimensions:max_width=6000,max_height=6000'];

        return [
            'profile_photo' => $image,
            'cover_photo' => $image,
            'remove_profile_photo' => ['sometimes', 'boolean', 'prohibits:profile_photo'],
            'remove_cover_photo' => ['sometimes', 'boolean', 'prohibits:cover_photo'],
        ];
    }

    public function execute(array $fields, Closure $submit): mixed
    {
        $disk = Storage::disk('local');
        $stored = [];

        try {
            foreach (['profile', 'cover'] as $kind) {
                $photo = $kind.'_photo';
                if (($fields[$photo] ?? null) instanceof UploadedFile) {
                    $path = $disk->putFile('pharmacy-review-photos', $fields[$photo]);
                    abort_if($path === false, 503, 'Could not store the pharmacy photo.');
                    $stored[] = $path;
                    $fields[$photo.'_path'] = $path;
                } elseif ($fields['remove_'.$photo] ?? false) {
                    $fields[$photo.'_path'] = null;
                }
                unset($fields[$photo], $fields['remove_'.$photo]);
            }

            return $submit($fields);
        } catch (Throwable $exception) {
            $disk->delete($stored);

            throw $exception;
        }
    }
}
