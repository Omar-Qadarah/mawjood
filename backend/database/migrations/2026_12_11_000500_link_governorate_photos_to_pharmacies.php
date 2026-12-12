<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('governorates', function (Blueprint $table): void {
            $table->foreignId('photo_pharmacy_id')->nullable()->constrained('pharmacies')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('governorates', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('photo_pharmacy_id');
        });
    }
};
