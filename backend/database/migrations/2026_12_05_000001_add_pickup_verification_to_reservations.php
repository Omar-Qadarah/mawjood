<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->text('pickup_code_secret')->nullable();
            $table->boolean('pickup_documents_required')->nullable();
        });
        Schema::table('prescriptions', function (Blueprint $table) {
            $table->string('picker_id_path')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('prescriptions', fn (Blueprint $table) => $table->dropColumn('picker_id_path'));
        Schema::table('reservations', fn (Blueprint $table) => $table->dropColumn(['pickup_code_secret', 'pickup_documents_required']));
    }
};
