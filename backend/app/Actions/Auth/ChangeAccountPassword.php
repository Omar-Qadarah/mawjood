<?php

namespace App\Actions\Auth;

use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

final class ChangeAccountPassword
{
    public function execute(User $account, array $data): User
    {
        return DB::transaction(function () use ($account, $data): User {
            $user = User::query()->lockForUpdate()->findOrFail($account->id);
            abort_if($user->anonymized_at !== null, 401);
            abort_unless($user->is_active, 403);
            if (! $user->password || ! Hash::check($data['current_password'], $user->password)) {
                throw ValidationException::withMessages(['current_password' => 'The current password is incorrect.']);
            }

            $user->password = $data['password'];
            $user->setRememberToken(null);
            $user->save();

            return $user;
        }, attempts: 3);
    }
}
