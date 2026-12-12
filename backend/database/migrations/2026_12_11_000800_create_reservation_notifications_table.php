<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reservation_notifications', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('reservation_id')->constrained()->cascadeOnDelete();
            $table->string('event', 16);
            $table->timestamp('occurred_at');
            $table->timestamp('read_at')->nullable();
            $table->timestamp('dismissed_at')->nullable();
            $table->unique(['reservation_id', 'event']);
            $table->index(['user_id', 'dismissed_at', 'occurred_at', 'id'], 'reservation_notifications_feed_index');
            $table->index(['user_id', 'dismissed_at', 'read_at'], 'reservation_notifications_unread_index');
        });

        $events = ['confirmed', 'rejected', 'cancelled', 'completed', 'expired'];
        DB::table('reservations')->select(['id', 'user_id', 'status', 'status_changed_at', 'created_at'])
            ->chunkById(250, function ($reservations) use ($events): void {
                $history = DB::table('audit_logs')->where('subject_type', 'App\\Models\\Reservation')
                    ->whereIn('subject_id', $reservations->pluck('id'))
                    ->whereIn('action', array_map(fn (string $event) => 'reservation.'.$event, $events))
                    ->orderBy('created_at')->orderBy('id')->get(['subject_id', 'action', 'created_at'])
                    ->groupBy('subject_id');
                $rows = [];

                foreach ($reservations as $reservation) {
                    $times = [];
                    if ($reservation->created_at !== null) {
                        $times['pending'] = $reservation->created_at;
                    }
                    foreach ($history->get($reservation->id, []) as $event) {
                        $times[substr($event->action, strlen('reservation.'))] ??= $event->created_at;
                    }
                    if (in_array($reservation->status, $events, true)) {
                        $times[$reservation->status] ??= $reservation->status_changed_at;
                    }
                    foreach ($times as $event => $time) {
                        if ($time === null) {
                            continue;
                        }
                        $rows[] = ['user_id' => $reservation->user_id, 'reservation_id' => $reservation->id,
                            'event' => $event, 'occurred_at' => $time];
                    }
                }
                DB::table('reservation_notifications')->insert($rows);
            });
    }

    public function down(): void
    {
        Schema::dropIfExists('reservation_notifications');
    }
};
