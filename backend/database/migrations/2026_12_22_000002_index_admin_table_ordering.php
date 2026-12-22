<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('medicines', function (Blueprint $table): void {
            $table->index('name_en');
            $table->index(['name_ar', 'name_en']);
        });
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->index('action');
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->dropIndex(['created_at']);
            $table->dropIndex(['action']);
        });
        Schema::table('medicines', function (Blueprint $table): void {
            $table->dropIndex(['name_ar', 'name_en']);
            $table->dropIndex(['name_en']);
        });
    }
};
