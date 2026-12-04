<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('insurance_companies', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('insurance_company_pharmacy', function (Blueprint $table) {
            $table->foreignId('insurance_company_id')->constrained()->cascadeOnDelete();
            $table->foreignId('pharmacy_id')->constrained()->cascadeOnDelete();
            $table->primary(['insurance_company_id', 'pharmacy_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('insurance_company_pharmacy');
        Schema::dropIfExists('insurance_companies');
    }
};
