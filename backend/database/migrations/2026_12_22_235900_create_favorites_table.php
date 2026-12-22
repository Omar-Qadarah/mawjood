<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('favorites', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            foreach (['medicine_id', 'pharmacy_id'] as $column) {
                $table->foreignId($column)->nullable()->constrained()->cascadeOnDelete();
                $table->unique(['user_id', $column]);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('favorites');
    }
};
