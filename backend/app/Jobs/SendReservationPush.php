<?php

namespace App\Jobs;

use App\Models\Membership;
use App\Models\PushSubscription;
use App\Models\ReservationNotification;
use App\Models\User;
use App\Support\PushKeys;
use GuzzleHttp\Client;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;
use Psr\Http\Client\ClientInterface;
use Psr\Log\NullLogger;
use Throwable;

class SendReservationPush implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public int $notificationId) {}

    public function handle(): void
    {
        $this->send(new Client(['timeout' => 5, 'connect_timeout' => 3, 'allow_redirects' => false]));
    }

    public function send(ClientInterface $transport): void
    {
        $keys = PushKeys::read();
        $notice = ReservationNotification::with('reservation:id,pharmacy_id')->find($this->notificationId);
        if (! $keys || ! $notice?->reservation || $notice->occurred_at->lt(now()->subMinutes(10))) {
            return;
        }

        $customers = User::whereKey($notice->user_id)->where('is_active', true)->whereNull('anonymized_at')->pluck('id');
        $owners = Membership::activeOwners()->where('memberships.pharmacy_id', $notice->reservation->pharmacy_id)
            ->whereHas('pharmacy', fn ($query) => $query->searchable())->pluck('memberships.user_id');
        $sender = null;
        $targets = PushSubscription::whereIn('user_id', $customers->merge($owners))
            ->where('created_at', '<=', $notice->occurred_at);
        foreach ($targets->lazyById() as $device) {
            $owner = $owners->contains($device->user_id);
            if (! $owner && ($notice->read_at || $notice->dismissed_at)) {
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
                $payload = json_encode([
                    'language' => $device->language, 'owner' => $owner, 'id' => $notice->reservation_id,
                ], JSON_THROW_ON_ERROR);
                $report = $sender->sendOneNotification(Subscription::create(['contentEncoding' => 'aes128gcm'] + $subscription), $payload);
                if ($report->isSubscriptionExpired()) {
                    PushSubscription::whereKey($device->id)->where('session_hash', $device->session_hash)->delete();
                } elseif (! $report->isSuccess()) {
                    Log::warning('Push service did not accept a reservation alert.', ['status' => $report->getResponse()?->getStatusCode()]);
                }
            } catch (Throwable $error) {
                Log::warning('Reservation push unavailable.', ['type' => $error::class]);
            }
        }
    }
}
