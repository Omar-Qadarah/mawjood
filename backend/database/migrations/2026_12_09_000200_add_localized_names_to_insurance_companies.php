<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('insurance_companies', function (Blueprint $table): void {
            $table->string('name_ar', 120)->nullable()->unique();
            $table->string('name_en', 120)->nullable()->unique();
        });
    }

    public function down(): void
    {
        Schema::table('insurance_companies', function (Blueprint $table): void {
            $table->dropUnique(['name_ar']);
            $table->dropUnique(['name_en']);
            $table->dropColumn(['name_ar', 'name_en']);
        });
    }
};

