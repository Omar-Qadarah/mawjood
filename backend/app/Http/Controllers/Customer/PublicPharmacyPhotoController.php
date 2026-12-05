<?php

namespace App\Http\Controllers\Customer;

use App\Enums\MembershipRole;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PublicPharmacyPhotoController extends Controller
{
    public function __invoke(Request $request, Pharmacy $pharmacy, string $photo): StreamedResponse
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
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
