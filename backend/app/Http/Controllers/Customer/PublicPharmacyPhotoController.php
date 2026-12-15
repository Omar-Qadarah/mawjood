<?php

namespace App\Http\Controllers\Customer;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use App\Support\BundledDirectoryImage;
use App\Support\DirectoryImagePreview;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class PublicPharmacyPhotoController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy, string $photo, DirectoryImagePreview $previews): Response
    {
        if ($pharmacy->status !== PharmacyStatus::Active) {
            $user = $request->user();
            abort_unless($user?->is_active && $user->anonymized_at === null
                && $user->platform_role === PlatformRole::Customer && $user->memberships()
                ->where('pharmacy_id', $pharmacy->id)->where('role', MembershipRole::Owner->value)
                ->where('is_active', true)->exists(), 404);
        }

        $path = $pharmacy->photoPath($photo);
        $disk = Storage::disk('local');
        abort_unless($path, 404);
        if (! $disk->exists($path)) {
            return BundledDirectoryImage::response($path);
        }
        if ($request->boolean('preview') && ($preview = $previews->forFile($disk->path($path)))) {
            $policy = $pharmacy->status === PharmacyStatus::Active ? 'private, no-cache' : 'private, no-store';

            return $previews->response($request, $preview, $policy);
        }

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
