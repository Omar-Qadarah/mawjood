<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Rules\AccountPassword;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class ChangePasswordController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'max:255'],
            'password' => [...AccountPassword::changeRules(), 'different:current_password'],
        ]);

        $user = DB::transaction(function () use ($request, $data): User {
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id);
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

        if ($request->hasSession()) {
            $request->user()->setRawAttributes($user->getAttributes(), true);
            $request->session()->regenerate(true);
        }

        return response()->noContent();
    }
}
