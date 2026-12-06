<?php

use App\Support\CheckedTable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        CheckedTable::create('prescriptions', function (Blueprint $table): void {
            $table->engine('InnoDB');
            $table->id();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('image_path')->nullable();
            $table->string('status', 20);
            $table->longText('extracted_payload')->nullable();
            $table->timestamp('confirmed_at')->nullable();
            $table->timestamp('delete_after')->default(DB::raw(DB::getDriverName() === 'sqlite'
                ? "(datetime('now', '+3 days'))"
                : '(CURRENT_TIMESTAMP + INTERVAL 3 DAY)'));
            $table->timestamp('image_deleted_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'id']);
        }, [
            'prescriptions_status_check' => "CAST(status AS BINARY) IN ('uploaded', 'extracted', 'confirmed', 'failed')",
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('prescriptions');
    }
};
