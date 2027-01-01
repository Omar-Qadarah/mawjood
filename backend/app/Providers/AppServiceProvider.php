<?php

namespace App\Providers;

use App\Notifications\RegisterPushEvents;
use App\Auth\RegisterSessionEvents;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\Reservation;
use App\Observers\DirectoryImageObserver;
use App\Observers\ReservationNotificationObserver;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Browser tests must use the built assets even while a local dev server is running.
        if ($this->app->environment('testing')) {
            Vite::useHotFile(storage_path('framework/testing/vite.hot'));
            config(['session.files' => storage_path('framework/testing/browser/sessions')]);
            if (PHP_SAPI === 'cli-server') {
                config([
                    'filesystems.disks.local.root' => storage_path('framework/testing/browser/private'),
                ]);
            }
        } elseif (PHP_SAPI === 'cli-server' && getenv('MAWJOOD_BUILT_ASSETS') === '1') {
            Vite::useHotFile(storage_path('framework/demo/vite.hot'));
        }

        Medicine::observe(DirectoryImageObserver::class);
        Pharmacy::observe(DirectoryImageObserver::class);
        Reservation::observe(ReservationNotificationObserver::class);

        RegisterPushEvents::register();
        RegisterSessionEvents::register();
        RegisterRateLimits::register();
    }
}
