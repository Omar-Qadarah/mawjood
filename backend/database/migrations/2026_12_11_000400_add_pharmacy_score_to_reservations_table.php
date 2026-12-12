<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->unsignedTinyInteger('pharmacy_score')->nullable();
            $table->index(['pharmacy_id', 'status', 'pharmacy_score'], 'reservations_pharmacy_score_index');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->dropIndex('reservations_pharmacy_score_index');
            $table->dropColumn('pharmacy_score');
        });
    }
};
