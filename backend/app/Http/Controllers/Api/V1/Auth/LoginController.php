<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Resources\UserResource;
use App\Support\PortalAccess;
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

        if (! $request->hasSession() || ! Auth::guard('web')->attemptWhen(
            $credentials,
            fn (User $user): bool => $request->routeIs('api.v1.auth.admin.login')
                ? $user->platform_role === PlatformRole::Admin
                : $user->platform_role === PlatformRole::Customer,
            $request->boolean('remember')
        )) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $request->session()->regenerate();

        $user = Auth::guard('web')->user();

        return UserResource::make($user)->additional([
            'redirect_url' => PortalAccess::destination($user, $request->session()->pull('url.intended')),
        ])->response();
    }
}