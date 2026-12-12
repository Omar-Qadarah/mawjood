<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->string('pickup_payment_method', 8)->nullable();
        });
        DB::table('reservations')->whereExists(fn ($query) => $query->from('reservation_sandbox_payments')
            ->whereColumn('reservation_id', 'reservations.id')->whereNotNull('stripe_session_id'))
            ->update(['pickup_payment_method' => 'card']);
    }

    public function down(): void
    {
        Schema::table('reservations', fn (Blueprint $table) => $table->dropColumn('pickup_payment_method'));
    }
};
