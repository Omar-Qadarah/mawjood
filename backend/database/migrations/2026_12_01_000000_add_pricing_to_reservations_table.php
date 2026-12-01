<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->decimal('subtotal', 26, 3)->nullable();
            $table->decimal('service_fee', 26, 3)->nullable();
            $table->char('pricing_currency', 3)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('reservations', fn (Blueprint $table) => $table->dropColumn([
            'subtotal', 'service_fee', 'pricing_currency',
        ]));
    }
};

