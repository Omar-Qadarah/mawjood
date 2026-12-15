<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class AccountProfileController extends Controller
{
    private const PHOTO_RULES = ['image', 'mimes:jpg,jpeg,png,webp', 'max:2048', 'dimensions:min_width=1,min_height=1'];

    public function update(Request $request): UserResource
    {
        $data = $request->validate(['name' => ['required', 'string', 'max:150']] + $this->avatarRules($request));

        return $this->saveProfile($request, $data, $request->routeIs('api.v1.admin.*') ? 'admin-avatars' : 'owner-avatars');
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

        return $this->saveProfile($request, $data, 'customer-avatars');
    }

    public function updateCustomerAvatar(Request $request): UserResource
    {
        $data = $request->validate([
            'avatar' => ['required_without:avatar_crop', ...self::PHOTO_RULES],
            'avatar_crop' => ['required_without:avatar', ...self::PHOTO_RULES],
            'avatar_use_original' => ['prohibited'],
        ] + $this->avatarRules($request));

        return $this->saveProfile($request, $data, 'customer-avatars');
    }

    public function removeCustomerAvatar(Request $request): UserResource
    {
        [$user, $paths] = DB::transaction(function () use ($request): array {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
            abort_if($user->anonymized_at !== null, 401);
            abort_unless($user->is_active, 403);

            $paths = array_unique(array_filter([$user->avatar_path, $user->avatar_original_path]));
            $user->forceFill(['avatar_path' => null, 'avatar_original_path' => null, 'avatar_crop_settings' => null])->save();

            return [$user, $paths];
        }, attempts: 3);

        if ($paths !== []) {
            Storage::disk('local')->delete($paths);
        }

        return UserResource::make($user);
    }

    private function saveProfile(Request $request, array $data, string $folder): UserResource
    {
        $disk = Storage::disk('local');
        $stored = [];
        try {
            foreach (['avatar', 'avatar_crop'] as $field) {
                if (isset($data[$field])) {
                    $path = $disk->putFile($folder, $data[$field]);
                    abort_if($path === false, 503, 'Could not store the profile photo.');
                    $stored[$field] = $path;
                }
            }

            [$user, $unused] = DB::transaction(function () use ($request, $data, $stored, $disk): array {
                $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
                abort_if($user->anonymized_at !== null, 401);
                abort_unless($user->is_active, 403);
                $previous = array_filter([$user->avatar_path, $user->avatar_original_path]);
                $source = $stored['avatar'] ?? $user->avatarSourcePath();
                $restore = isset($data['avatar_use_original']);
                if (!isset($stored['avatar']) && (isset($stored['avatar_crop']) || $restore)) {
                    abort_unless($source && hash_equals(hash('sha256', $source), $data['avatar_source_version'])
                        && $disk->exists($source), 409, 'The original profile photo changed or is unavailable. Reload your profile or upload the photo again.');
                }

                $user->name = $data['name'] ?? $user->name;
                if (isset($stored['avatar_crop'])) {
                    $user->avatar_path = $stored['avatar_crop'];
                    $user->avatar_original_path = $source;
                    $user->avatar_crop_settings = $data['avatar_crop_settings'];
                } elseif (isset($stored['avatar']) || $restore) {
                    $user->avatar_path = $source;
                    $user->avatar_original_path = null;
                    $user->avatar_crop_settings = null;
                }
                $user->save();

                return [$user, array_values(array_unique(array_diff($previous, [$user->avatar_path, $user->avatar_original_path])))];
            }, attempts: 3);
        } catch (Throwable $exception) {
            if ($stored !== []) {
                $disk->delete(array_values($stored));
            }

            throw $exception;
        }

        if ($unused !== []) {
            $disk->delete($unused);
        }

        $request->user()->setRawAttributes($user->getAttributes(), true);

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
