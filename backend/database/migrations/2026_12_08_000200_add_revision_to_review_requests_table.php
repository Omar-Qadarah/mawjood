<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('review_requests', function (Blueprint $table) {
            $table->foreignId('revision_of_id')->nullable()->unique()
                ->constrained('review_requests')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('review_requests', function (Blueprint $table) {
            $table->dropForeign(['revision_of_id']);
            $table->dropUnique(['revision_of_id']);
            $table->dropColumn('revision_of_id');
        });
    }
};
