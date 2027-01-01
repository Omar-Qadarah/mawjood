<?php

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

final class RemoveAccountAvatar
{
    public function execute(User $account): User
    {
        [$user, $paths] = DB::transaction(function () use ($account): array {
            $user = User::query()->lockForUpdate()->findOrFail($account->id);
            abort_if($user->anonymized_at !== null, 401);
            abort_unless($user->is_active, 403);

            $paths = array_unique(array_filter([$user->avatar_path, $user->avatar_original_path]));
            $user->forceFill(['avatar_path' => null, 'avatar_original_path' => null, 'avatar_crop_settings' => null])->save();

            return [$user, $paths];
        }, attempts: 3);

        if ($paths !== []) {
            Storage::disk('local')->delete($paths);
        }

        return $user;
    }
}
