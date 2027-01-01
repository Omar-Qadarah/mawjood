<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

final class ThrottleReservationCompletion extends ThrottleRequests
{
    protected function handleRequest($request, Closure $next, array $limits): Response
    {
        // A second pickup must see the first outcome before checking the owner's failure budget.
        // Concurrent file locks can fail during release on Windows. Use the existing lock table.
        $store = Cache::getDefaultDriver() === 'file' ? 'database' : null;
        $lock = Cache::store($store)->lock('pickup-owner:'.$request->user()->getAuthIdentifier(), 60);
        try {
            $lock->betweenBlockedAttemptsSleepFor(25)->block(3);
        } catch (LockTimeoutException) {
            throw new ThrottleRequestsException(headers: ['Retry-After' => 1]);
        }

        try {
            return parent::handleRequest($request, $next, $limits);
        } finally {
            $lock->release();
        }
    }
}

