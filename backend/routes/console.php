<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use App\Actions\Reservation\RecordPickupReminders;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('reservations:expire')->everyMinute()->withoutOverlapping(5);
Schedule::command('reservations:refund-expired')->everyMinute()->withoutOverlapping(10);
Schedule::call(fn () => app(RecordPickupReminders::class)->execute())
    ->name('reservations:pickup-reminders')->everyMinute()->withoutOverlapping(5);
Schedule::command('prescriptions:purge-images')->hourly()->withoutOverlapping();
