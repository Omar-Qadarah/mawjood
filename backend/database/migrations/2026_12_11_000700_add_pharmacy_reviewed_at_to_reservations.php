<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->timestamp('pharmacy_reviewed_at')->nullable();
            $table->index(['pharmacy_id', 'status', 'pharmacy_reviewed_at', 'id'], 'reservations_pharmacy_review_date_index');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table): void {
            $table->dropIndex('reservations_pharmacy_review_date_index');
            $table->dropColumn('pharmacy_reviewed_at');
        });
    }
};
