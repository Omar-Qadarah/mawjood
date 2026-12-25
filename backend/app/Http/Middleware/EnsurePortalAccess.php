<?php

namespace App\Http\Middleware;

use App\Support\PortalAccess;
use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePortalAccess
{
    public function handle(Request $request, Closure $next, string $portal): Response
    {
        if ($portal === 'reservation' && ! $request->filled('reservation')
            && ! ($request->filled('pharmacy') && $request->filled('listing'))) {
            return $next($request);
        }

        $user = $request->user();
        if (! $user) {
            if ($request->expectsJson() || $request->is('api/*')) {
                throw new AuthenticationException;
            }

            if ($portal === 'admin') {
                $lang = $request->query('lang');

                return redirect()->guest(route('admin.login', in_array($lang, ['ar', 'en'], true) ? ['lang' => $lang] : []));
            }

            return redirect()->guest(route('login'));
        }

        $requiredRole = $portal === 'reservation' ? 'customer' : $portal;
        $role = ($request->attributes->get('customerPageRole') ?? PortalAccess::role($user));
        if ($role !== $requiredRole) {
            $privateReservation = $request->is('api/*') && $request->route('reservation') !== null;
            $adminCancellation = $role === 'admin' && $request->routeIs('api.v1.reservations.cancel');
            abort($privateReservation && ! $adminCancellation ? 404 : 403);
        }

        return $next($request);
    }
}
