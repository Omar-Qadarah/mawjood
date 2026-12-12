<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\AccountPasswordRecovery;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Rules\AccountPassword;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class CustomerPasswordRecoveryController extends Controller
{
    public function sendLink(Request $request, AccountPasswordRecovery $recovery): Response
    {
        $data = $request->validate(['email' => ['required', 'string', 'email', 'max:190']]);
        $recovery->sendLink($data['email'], PlatformRole::Customer);

        return response()->noContent();
    }

    public function reset(Request $request, AccountPasswordRecovery $recovery): Response
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:190'],
            'token' => ['required', 'string', 'max:1024'],
            'password' => AccountPassword::changeRules(),
        ]);
        $user = $recovery->reset($data, PlatformRole::Customer);

        if (! $user) {
            throw ValidationException::withMessages(['token' => 'This reset link is invalid or expired. Request a new link.']);
        }

        if ($request->hasSession() && Auth::guard('web')->id() === $user->id) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->noContent();
    }
}
