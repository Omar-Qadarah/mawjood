<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservation_sandbox_payments', function (Blueprint $table): void {
            $table->string('stripe_payment_intent_id')->nullable()->unique();
        });

        DB::table('reservation_notifications')->insertOrIgnoreUsing(
            ['reservation_id', 'user_id', 'event', 'occurred_at'],
            DB::table('reservation_sandbox_payments as payments')
                ->join('reservations', 'reservations.id', '=', 'payments.reservation_id')
                ->whereNotNull('payments.paid_at')
                ->select('payments.reservation_id', 'reservations.user_id')
                ->selectRaw('? as event, payments.paid_at', ['paid']),
        );
    }

    public function down(): void
    {
        Schema::table('reservation_sandbox_payments', function (Blueprint $table): void {
            $table->dropUnique(['stripe_payment_intent_id']);
            $table->dropColumn('stripe_payment_intent_id');
        });
    }
};
