<?php

namespace App\Actions\Notifications;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

final class DeviceSubscriptions
{
    private function owned(User $user, string $endpoint, string $session): Builder
    {
        return PushSubscription::where('user_id', $user->id)
            ->where('endpoint_hash', hash('sha256', $endpoint))
            ->where('session_hash', $session);
    }

    public function remove(User $user, string $endpoint, string $session): void
    {
        $this->owned($user, $endpoint, $session)->delete();
    }

    public function check(User $user, string $endpoint, string $session, mixed $language): bool
    {
        $owned = $this->owned($user, $endpoint, $session);
        $device = $owned->first(['id', 'language']);
        if ($device && in_array($language, ['ar', 'en'], true) && $device->language !== $language) {
            $owned->update(['language' => $language]);
        }

        return $device !== null;
    }

    public function subscribe(User $user, string $endpoint, string $session, array $input): void
    {
        PushSubscription::updateOrCreate(['endpoint_hash' => hash('sha256', $endpoint)], [
            'user_id' => $user->id,
            'session_hash' => $session,
            'language' => $input['language'],
            'subscription' => ['endpoint' => $endpoint, 'keys' => $input['keys']],
        ]);
    }
}
