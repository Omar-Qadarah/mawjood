<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->text('prescription_remainder')->nullable();
            $table->foreignId('continued_from_reservation_id')->nullable()->unique()
                ->constrained('reservations')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('continued_from_reservation_id');
            $table->dropColumn('prescription_remainder');
        });
    }
};
