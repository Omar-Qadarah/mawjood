<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

final class EndInactiveSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->hasSession() && ! $request->routeIs('customer.pharmacies.photo', 'demo.medicines.photo')) {
            $guard = Auth::guard('web');
            $user = $guard->user();
            if ($user && (! $user->is_active || $user->anonymized_at !== null)) {
                $guard->logoutCurrentDevice();
                $request->session()->invalidate();
                $request->session()->regenerateToken();

                if ($request->is('api/*')) {
                    return response()->json(['message' => 'Unauthenticated.'], 401)
                        ->header('Cache-Control', 'private, no-store');
                }
            }
        }

        return $next($request);
    }
}
