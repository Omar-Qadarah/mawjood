<?php

namespace App\Jobs;

use App\Enums\PlatformRole;
use App\Models\PushSubscription;
use App\Models\ReviewRequest;
use App\Models\User;
use App\Support\PushDelivery;
use App\Support\PushKeys;
use GuzzleHttp\Client;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Psr\Http\Client\ClientInterface;

class SendPharmacyReviewPush implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public function __construct(public int $reviewId) {}

    public function handle(): void
    {
        $this->send(new Client(['timeout' => 5, 'connect_timeout' => 3, 'allow_redirects' => false]));
    }

    public function send(ClientInterface $transport): void
    {
        $keys = PushKeys::read();
        $review = ReviewRequest::find($this->reviewId, ['id', 'type', 'status', 'submitted_at']);
        if (! $keys || ! $review?->isPendingPharmacyReview() || $review->submitted_at->lt(now()->subMinutes(10))) {
            return;
        }

        $admins = User::select('id')->where('platform_role', PlatformRole::Admin)
            ->where('is_active', true)->whereNull('anonymized_at');
        $targets = PushSubscription::whereIn('user_id', $admins)->where('created_at', '<=', $review->submitted_at);
        PushDelivery::send($transport, $targets, $keys, static fn () => [
            'type' => 'pharmacy-review', 'id' => $review->id,
        ]);
    }
}
