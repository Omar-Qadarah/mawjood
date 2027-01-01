<?php

namespace App\Notifications;

use App\Jobs\SendPharmacyReviewPush;
use App\Jobs\SendReservationPush;
use App\Models\PushSubscription;
use App\Models\ReservationNotification;
use App\Models\ReviewRequest;
use App\Support\PushKeys;
use Illuminate\Support\Facades\DB;

final class RegisterPushEvents
{
    public static function register(): void
    {
        ReviewRequest::created(static function (ReviewRequest $review) {
            if ($review->isPendingPharmacyReview()) {
                self::queuePush(new SendPharmacyReviewPush($review->id));
            }
        });
        ReservationNotification::created(static fn (ReservationNotification $notice) =>
            self::queuePush(new SendReservationPush($notice->id)));
    }

    private static function queuePush(SendReservationPush|SendPharmacyReviewPush $job): void
    {
        if (! PushKeys::read()) {
            return;
        }

        DB::afterCommit(static function () use ($job) {
            try {
                if (PushSubscription::query()->exists()) {
                    dispatch($job)->onQueue('push');
                }
            } catch (\Throwable $error) {
                logger()->warning('Could not schedule push.', ['job' => $job::class, 'type' => $error::class]);
            }
        });
    }
}
