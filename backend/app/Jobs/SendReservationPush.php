<?php

namespace App\Jobs;

use App\Enums\PlatformRole;
use App\Models\Membership;
use App\Models\PushSubscription;
use App\Models\ReservationNotification;
use App\Models\User;
use App\Support\PushDelivery;
use App\Support\PushKeys;
use GuzzleHttp\Client;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Psr\Http\Client\ClientInterface;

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

        $customers = User::whereKey($notice->user_id)->where('platform_role', PlatformRole::Customer)
            ->where('is_active', true)->whereNull('anonymized_at')->pluck('id');
        $owners = Membership::activeOwners()->where('memberships.pharmacy_id', $notice->reservation->pharmacy_id)
            ->whereHas('pharmacy', fn ($query) => $query->searchable())->pluck('memberships.user_id');
        $targets = PushSubscription::whereIn('user_id', $customers->merge($owners))
            ->where('created_at', '<=', $notice->occurred_at);
        PushDelivery::send($transport, $targets, $keys, static function (PushSubscription $device) use ($owners, $notice) {
            $owner = $owners->contains($device->user_id);
            if (! $owner && ($notice->read_at || $notice->dismissed_at)) {
                return null;
            }

            return ['owner' => $owner, 'id' => $notice->reservation_id];
        });
    }
}
