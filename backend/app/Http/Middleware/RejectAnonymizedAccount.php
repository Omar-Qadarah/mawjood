<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RejectAnonymizedAccount
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->anonymized_at !== null) {
            throw new AuthenticationException;
        }

        return $next($request);
    }
}
