<?php

namespace App\Providers;

use App\Jobs\SendPharmacyReviewPush;
use App\Jobs\SendReservationPush;
use App\Models\ReviewRequest;
use App\Models\PushSubscription;
use App\Models\ReservationNotification;
use App\Support\PushKeys;
use App\Support\FileSessionRevocation;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Support\Facades\Event;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Observers\DirectoryImageObserver;
use App\Observers\ReservationNotificationObserver;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Illuminate\Support\Str;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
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

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Browser tests must use the built assets even while a local dev server is running.
        if ($this->app->environment('testing')) {
            Vite::useHotFile(storage_path('framework/testing/vite.hot'));
            if (PHP_SAPI === 'cli-server') {
                config([
                    'filesystems.disks.local.root' => storage_path('framework/testing/browser/private'),
                    'session.files' => storage_path('framework/testing/browser/sessions'),
                ]);
            }
        } elseif (PHP_SAPI === 'cli-server' && getenv('MAWJOOD_BUILT_ASSETS') === '1') {
            Vite::useHotFile(storage_path('framework/demo/vite.hot'));
        }

        Medicine::observe(DirectoryImageObserver::class);
        Pharmacy::observe(DirectoryImageObserver::class);
        Reservation::observe(ReservationNotificationObserver::class);
        ReviewRequest::created(static function (ReviewRequest $review) {
            if ($review->isPendingPharmacyReview()) {
                self::queuePush(new SendPharmacyReviewPush($review->id));
            }
        });
        ReservationNotification::created(static fn (ReservationNotification $notice) =>
            self::queuePush(new SendReservationPush($notice->id)));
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

        RateLimiter::for('smart-search', function (Request $request) {
            $userId = $request->user('sanctum')?->id;

            return Limit::perMinute(10)->by($userId ?? $request->ip())
                ->response(function (Request $request, array $headers) use ($userId) {
                    DB::table('ai_requests')->insert([
                        'user_id' => $userId,
                        'feature' => 'smart_search',
                        'model' => config('services.ollama.smart_search_model'),
                        'status' => 'rejected',
                        'error_code' => 'rate_limited',
                        'created_at' => now(),
                    ]);

                    return response()->json(['message' => 'Too many smart search requests.'], 429, $headers);
                });
        });

        // User registration: 6 requests per minute per IP.
        RateLimiter::for('register', function (Request $request) {
            return Limit::perMinute(6)
                ->by($request->ip());
        });

        // Login: 5 requests per minute per email and IP.
        RateLimiter::for('login', function (Request $request) {
            $value = $request->input('email');
            $email = is_string($value) ? Str::lower(trim($value)) : '';

            return Limit::perMinute(5)
                ->by($email.'|'.$request->ip());
        });

        // Pharmacy registration: 3 requests per minute per IP.
        RateLimiter::for('pharmacy-register', function (Request $request) {
            return Limit::perMinute(3)
                ->by($request->ip());
        });
    }
}
