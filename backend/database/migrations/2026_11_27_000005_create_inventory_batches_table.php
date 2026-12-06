<?php

use App\Support\CheckedTable;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        CheckedTable::create('inventory_batches', function (Blueprint $table): void {
            $table->engine('InnoDB');
            $table->id();
            $table->foreignId('inventory_item_id')->constrained()->restrictOnDelete();
            $table->string('batch_no', 60);
            $table->date('expiry_date');
            $table->unsignedInteger('quantity_on_hand');
            $table->unsignedInteger('quantity_held')->default(0);
            $table->string('status', 20);
            $table->timestamps();

            $table->unique(['inventory_item_id', 'id']);
        }, [
            'inventory_batches_held_quantity_check' => 'quantity_held <= quantity_on_hand',
            'inventory_batches_status_check' => "CAST(status AS BINARY) IN ('active', 'quarantined', 'damaged', 'recalled', 'inactive')",
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_batches');
    }
};
