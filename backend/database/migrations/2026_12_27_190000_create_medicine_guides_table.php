<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('medicine_guides', function (Blueprint $table): void {
            $table->foreignId('medicine_id')->primary()->constrained()->cascadeOnDelete();
            $table->string('package_key', 64);
            $table->json('content');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('medicine_guides');
    }
};
