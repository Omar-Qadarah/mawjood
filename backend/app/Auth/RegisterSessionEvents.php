<?php

namespace App\Auth;

use App\Models\PushSubscription;
use App\Support\FileSessionRevocation;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Support\Facades\Event;

final class RegisterSessionEvents
{
    public static function register(): void
    {
        Event::listen(Login::class, static function (Login $event) {
            if ($event->guard === 'web' && request()->hasSession()) {
                FileSessionRevocation::signedIn(request()->session(), $event->user);
            }
        });
        Event::listen(Logout::class, static function (Logout $event) {
            if ($event->user && request()->hasSession() && request()->session()->pull('device_push')) {
                PushSubscription::where('user_id', $event->user->getAuthIdentifier())
                    ->where('session_hash', hash('sha256', request()->session()->getId()))->delete();
            }
        });
    }
}
