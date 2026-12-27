<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Session\FileSessionHandler;
use Illuminate\Session\Store;
use Illuminate\Support\Str;

final class FileSessionRevocation
{
    // File sessions have no user index. The marker expires with the last pre-revocation session.
    private static function key(User $user): string
    {
        return 'revoked-'.app()->environment().'-'.$user->getKey();
    }

    public static function revoke(User $user): void
    {
        $handler = session()->getHandler();
        if ($handler instanceof FileSessionHandler) {
            $handler->write(self::key($user), Str::random(32));
        }
    }

    public static function signedIn(Store $session, User $user): void
    {
        $handler = $session->getHandler();
        if ($handler instanceof FileSessionHandler) {
            $session->put('account_generation', $handler->read(self::key($user)));
        }
    }

    public static function revoked(Store $session, User $user): bool
    {
        $handler = $session->getHandler();
        if (! $handler instanceof FileSessionHandler) {
            return false;
        }

        $marker = $handler->read(self::key($user));

        return $marker !== '' && $marker !== $session->get('account_generation');
    }
}
