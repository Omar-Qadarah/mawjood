<?php

namespace App\Actions\Auth;

use App\Enums\PlatformRole;
use App\Models\PushSubscription;
use App\Models\User;
use App\Notifications\AdminPasswordReset;
use App\Notifications\CustomerPasswordReset;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use InvalidArgumentException;
use SensitiveParameter;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class AccountPasswordRecovery
{
    public function sendLink(string $email, PlatformRole $role): void
    {
        $account = $this->account($email, $role);

        DB::transaction(function () use ($account, $role): void {
            User::query()->where($account)->lockForUpdate()->first();

            Password::sendResetLink($account, static function (User $user, #[SensitiveParameter] string $token) use ($role): void {
                $notification = $role === PlatformRole::Admin
                    ? new AdminPasswordReset($token)
                    : new CustomerPasswordReset(Crypt::encryptString("customer:{$user->id}:{$token}"));

                DB::afterCommit(static function () use ($user, $notification): void {
                    try {
                        $user->notify($notification->locale($user->locale === 'ar' ? 'ar' : 'en'));
                    } catch (InvalidArgumentException|TransportExceptionInterface $exception) {
                        Log::warning('Password reset email delivery failed.', ['transport_error' => $exception::class]);
                    }
                });
            });
        }, attempts: 3);
    }

    public function reset(#[SensitiveParameter] array $submitted, PlatformRole $role): ?User
    {
        $account = $this->account($submitted['email'], $role);

        return DB::transaction(function () use ($account, $submitted, $role): ?User {
            $user = User::query()->where($account)->lockForUpdate()->first();
            if (! $user) {
                return null;
            }

            $token = $this->brokerToken($submitted['token'], $user, $role);
            if ($token === null) {
                return null;
            }

            $status = Password::reset($account + ['token' => $token, 'password' => $submitted['password']], static function (User $user, #[SensitiveParameter] string $password): void {
                $user->password = $password;
                $user->setRememberToken(null);
                $user->save();
                PushSubscription::where('user_id', $user->id)->delete();

                if (config('session.driver') === 'database') {
                    DB::connection(config('session.connection'))->table(config('session.table'))->where('user_id', $user->id)->delete();
                }

                DB::afterCommit(static fn () => event(new PasswordReset($user)));
            });

            return $status === Password::PASSWORD_RESET ? $user : null;
        }, attempts: 3);
    }

    private function account(string $email, PlatformRole $role): array
    {
        return [
            'email' => Str::lower(trim($email)),
            'platform_role' => $role->value,
            'is_active' => true,
            'anonymized_at' => null,
        ];
    }

    private function brokerToken(#[SensitiveParameter] string $token, User $user, PlatformRole $role): ?string
    {
        if ($role === PlatformRole::Admin) {
            return $token;
        }

        // Bind the customer link to this account and keep its broker token out of the admin flow.
        try {
            $payload = Crypt::decryptString($token);
        } catch (DecryptException) {
            return null;
        }

        $prefix = "customer:{$user->id}:";

        return str_starts_with($payload, $prefix) ? substr($payload, strlen($prefix)) : null;
    }
}
