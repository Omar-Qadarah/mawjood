<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\UserResource;
use App\Support\PortalAccess;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class LoginController extends Controller
{
    public function __invoke(LoginRequest $request): JsonResponse
    {
        $credentials = [
            'email' => $request->validated('email'),
            'password' => $request->validated('password'),
            'is_active' => true,
            fn ($query) => $query->whereNull('anonymized_at'),
        ];

        $link = null;
        if ($request->has('google_link')) {
            $link = $request->hasSession() ? $request->session()->get('google_link') : null;
            if (! $link || $link['expires'] <= time() || $request->routeIs('api.v1.auth.admin.login')
                || $link['email'] !== $credentials['email'] || ! is_string($request->input('google_link'))
                || ! hash_equals($link['token'], $request->input('google_link'))) {
                throw ValidationException::withMessages(['google_link' => ['Restart Google sign-in.']]);
            }
            $credentials['id'] = $link['id'];
        }

        if (! $request->hasSession() || ! Auth::guard('web')->attemptWhen(
            $credentials,
            fn (User $user): bool => $request->routeIs('api.v1.auth.admin.login')
                ? $user->platform_role === PlatformRole::Admin
                : $user->platform_role === PlatformRole::Customer && (! $link || $this->linkGoogle($user, $link)),
            $request->boolean('remember')
        )) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $request->session()->forget('google_link');
        $request->session()->regenerate();

        $user = Auth::guard('web')->user();

        return UserResource::make($user)->additional([
            'redirect_url' => PortalAccess::destination($user, $request->session()->pull('url.intended')),
        ])->response();
    }

    private function linkGoogle(User $user, array $link): bool
    {
        // attemptWhen invokes this only after checking the local password.
        try {
            return User::whereKey($user->id)->where('email', $link['email'])
                ->where('platform_role', PlatformRole::Customer)->where('is_active', true)
                ->whereNull('anonymized_at')->whereNull('google_id')
                ->update(['google_id' => $link['sub'], 'email_verified_at' => now()]) === 1;
        } catch (UniqueConstraintViolationException) {
            return false;
        }
    }
}
