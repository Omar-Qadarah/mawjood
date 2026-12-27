<?php

namespace App\Support;

use App\Models\PushSubscription;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use Psr\Http\Client\ClientInterface;
use Psr\Log\NullLogger;
use Throwable;

final class PushDelivery
{
    public static function send(ClientInterface $transport, Builder $targets, array $keys, callable $message): void
    {
        $sender = null;
        foreach ($targets->lazyById() as $device) {
            $data = $message($device);
            if ($data === null) {
                continue;
            }
            try {
                $subscription = $device->subscription;
                if (! PushSubscription::allowedEndpoint($subscription['endpoint'])) {
                    continue;
                }
                $sender ??= new WebPush(
                    ['VAPID' => $keys + ['subject' => config('push.subject')]],
                    ['TTL' => 300],
                    $transport,
                    logger: new NullLogger(),
                );
                $payload = json_encode(['language' => $device->language] + $data, JSON_THROW_ON_ERROR);
                $report = $sender->sendOneNotification(Subscription::create(['contentEncoding' => 'aes128gcm'] + $subscription), $payload);
                if ($report->isSubscriptionExpired()) {
                    PushSubscription::whereKey($device->id)->where('session_hash', $device->session_hash)->delete();
                } elseif (! $report->isSuccess()) {
                    Log::warning('Push service did not accept an alert.', ['status' => $report->getResponse()?->getStatusCode()]);
                }
            } catch (Throwable $error) {
                Log::warning('Push unavailable.', ['type' => $error::class]);
            }
        }
    }
}
