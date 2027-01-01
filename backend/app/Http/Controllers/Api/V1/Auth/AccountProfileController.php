<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\RemoveAccountAvatar;
use App\Actions\Auth\SaveAccountProfile;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Rules\ImageUpload;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AccountProfileController extends Controller
{
    public function __construct(
        private readonly SaveAccountProfile $profile,
    ) {}

    private const PHOTO_RULES = [...ImageUpload::RULES, 'max:2048', 'dimensions:min_width=1,min_height=1'];

    public function update(Request $request): UserResource
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:150']] + $this->avatarRules($request));

        return $this->profile->execute($request, $data, $request->routeIs('api.v1.admin.*') ? 'admin-avatars' : 'owner-avatars');
    }

    private function avatarRules(Request $request): array
    {
        $photoRules = ['nullable', ...self::PHOTO_RULES];

        return [
            'avatar' => $photoRules,
            'avatar_crop' => $photoRules,
            'avatar_use_original' => ['sometimes', 'accepted', 'prohibits:avatar,avatar_crop'],
            'avatar_source_version' => [
                Rule::requiredIf(fn () => ! $request->hasFile('avatar') && ($request->hasFile('avatar_crop') || $request->boolean('avatar_use_original'))),
                'nullable', 'string', 'size:64', 'regex:/^[a-f0-9]+$/D',
            ],
            'avatar_crop_settings' => ['required_with:avatar_crop', 'array:zoom,horizontal,vertical'],
            'avatar_crop_settings.zoom' => ['required_with:avatar_crop', 'numeric', 'between:1,3'],
            'avatar_crop_settings.horizontal' => ['required_with:avatar_crop', 'integer', 'between:0,100'],
            'avatar_crop_settings.vertical' => ['required_with:avatar_crop', 'integer', 'between:0,100'],
        ];
    }

    public function updateCustomerName(Request $request): UserResource
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:150']]);

        return $this->profile->execute($request, $data, 'customer-avatars');
    }

    public function updateCustomerAvatar(Request $request): UserResource
    {
        $data = $request->validate([
            'avatar' => ['required_without:avatar_crop', ...self::PHOTO_RULES],
            'avatar_crop' => ['required_without:avatar', ...self::PHOTO_RULES],
            'avatar_use_original' => ['prohibited'],
        ] + $this->avatarRules($request));

        return $this->profile->execute($request, $data, 'customer-avatars');
    }

    public function removeCustomerAvatar(Request $request, RemoveAccountAvatar $remove): UserResource
    {
        $user = $remove->execute($request->user());

        return UserResource::make($user);
    }

    public function avatar(Request $request): StreamedResponse
    {
        return $this->photo($request->user()->avatar_path);
    }

    public function originalAvatar(Request $request): StreamedResponse
    {
        return $this->photo($request->user()->avatarSourcePath());
    }

    private function photo(?string $path): StreamedResponse
    {
        $disk = Storage::disk('local');
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
