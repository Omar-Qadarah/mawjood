<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('inventory_batches', function (Blueprint $table): void {
            $table->decimal('purchase_unit_cost', 10, 3)->unsigned()->nullable();
            $table->char('purchase_currency', 3)->nullable();
        });

        Schema::table('reservations', function (Blueprint $table): void {
            $table->decimal('cost_of_goods', 26, 3)->unsigned()->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('reservations', fn (Blueprint $table) => $table->dropColumn('cost_of_goods'));
        Schema::table('inventory_batches', fn (Blueprint $table) => $table->dropColumn(['purchase_unit_cost', 'purchase_currency']));
    }
};
