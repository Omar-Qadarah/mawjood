<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'sqlite') {
            // Adding the foreign key inline preserves the checks on the existing table.
            DB::statement('ALTER TABLE reservations ADD COLUMN continued_from_reservation_id INTEGER REFERENCES reservations(id) ON DELETE RESTRICT');
            Schema::table('reservations', function (Blueprint $table): void {
                $table->unique('continued_from_reservation_id');
                $table->text('prescription_remainder')->nullable();
            });

            return;
        }

        Schema::table('reservations', function (Blueprint $table): void {
            $table->text('prescription_remainder')->nullable();
            $table->foreignId('continued_from_reservation_id')->nullable()->unique()
                ->constrained('reservations')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'sqlite') {
            Schema::table('reservations', function (Blueprint $table): void {
                $table->dropUnique(['continued_from_reservation_id']);
                $table->dropColumn(['continued_from_reservation_id', 'prescription_remainder']);
            });

            return;
        }

        Schema::table('reservations', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('continued_from_reservation_id');
            $table->dropColumn('prescription_remainder');
        });
    }
};
