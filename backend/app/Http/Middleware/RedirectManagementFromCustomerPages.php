<?php

namespace App\Http\Middleware;

use App\Support\PortalAccess;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class RedirectManagementFromCustomerPages
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->isMethod('GET') || ! $request->routeIs('customer.*')
            || $request->routeIs('customer.pharmacies.photo') || ! $request->user()) {
            return $next($request);
        }

        $role = PortalAccess::role($request->user());
        if ($role === 'owner' && $request->routeIs('customer.signup') && $request->query('from') === 'owner') {
            return $next($request);
        }

        if (in_array($role, ['admin', 'owner'], true)) {
            $lang = $request->query('lang');
            $query = in_array($lang, ['ar', 'en'], true) ? '?lang='.$lang : '';

            return redirect('/'.$role.$query)->header('Cache-Control', 'private, no-store');
        }

        $request->attributes->set('customerPageRole', $role);

        return $next($request);
    }
}
