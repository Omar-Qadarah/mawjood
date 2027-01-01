<?php

namespace App\Actions\Auth;

use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

final class SaveAccountProfile
{
    public function execute(Request $request, array $data, string $folder): UserResource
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
}
