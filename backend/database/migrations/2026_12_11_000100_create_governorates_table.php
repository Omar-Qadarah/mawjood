<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('governorates', function (Blueprint $table) {
            $table->string('code', 32)->primary();
            $table->string('name_ar', 100);
            $table->string('name_en', 100);
            $table->decimal('latitude', 9, 6);
            $table->decimal('longitude', 9, 6);
            $table->unsignedTinyInteger('home_order')->nullable()->index();
            $table->unsignedTinyInteger('tour_order')->nullable()->index();
            $table->json('map_bounds')->nullable();
            $table->string('photo_type', 32)->nullable();
            $table->mediumText('photo_data')->charset('binary')->nullable();
            $table->timestamps();
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('governorates');
    }
};

