<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reservation_sandbox_payments', function (Blueprint $table): void {
            $table->string('expiry_refund_id')->nullable()->unique();
            $table->string('expiry_refund_status', 20)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('reservation_sandbox_payments', function (Blueprint $table): void {
            $table->dropUnique(['expiry_refund_id']);
            $table->dropColumn(['expiry_refund_id', 'expiry_refund_status']);
        });
    }
};
