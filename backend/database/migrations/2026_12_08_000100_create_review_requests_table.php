<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('review_requests', function (Blueprint $table) {
            $table->id();
            $table->string('type', 32);
            $table->string('status', 16)->default('pending');
            $table->foreignId('pharmacy_id')->constrained()->restrictOnDelete();
            $table->foreignId('submitted_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('decided_by')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignId('insurance_company_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('pending_key', 100)->nullable()->unique();
            $table->string('search_text', 600);
            $table->json('approved_data')->nullable();
            $table->json('proposed_data');
            $table->text('rejection_reason')->nullable();
            $table->timestamp('submitted_at');
            $table->timestamp('decided_at')->nullable();
            $table->index(['status', 'type', 'id']);
            $table->index(['pharmacy_id', 'type', 'id']);
        });

        $fields = ['name_ar', 'name_en', 'license_no', 'phone', 'email', 'address',
            'governorate', 'city', 'latitude', 'longitude', 'opening_hours'];
        DB::table('pharmacies')->where('status', 'pending')->chunkById(100, function ($pharmacies) use ($fields): void {
            foreach ($pharmacies as $pharmacy) {
                $owner = DB::table('memberships')->join('users', 'users.id', '=', 'memberships.user_id')
                    ->where('memberships.pharmacy_id', $pharmacy->id)->where('memberships.role', 'owner')
                    ->where('memberships.is_active', true)->where('users.is_active', true)
                    ->whereNull('users.anonymized_at')->orderBy('memberships.id')->value('users.id');
                if ($owner === null) {
                    continue;
                }

                $proposed = array_intersect_key((array) $pharmacy, array_flip($fields));
                $proposed['opening_hours'] = $pharmacy->opening_hours === null ? null : json_decode($pharmacy->opening_hours, true);
                $proposed['insurer_ids'] = DB::table('insurance_company_pharmacy')
                    ->join('insurance_companies', 'insurance_companies.id', '=', 'insurance_company_pharmacy.insurance_company_id')
                    ->where('insurance_company_pharmacy.pharmacy_id', $pharmacy->id)
                    ->where('insurance_companies.is_active', true)
                    ->orderBy('insurance_company_id')->pluck('insurance_company_id')->map(fn ($id) => (int) $id)->all();
                DB::table('review_requests')->insert([
                    'type' => 'pharmacy_registration', 'status' => 'pending', 'pharmacy_id' => $pharmacy->id,
                    'submitted_by' => $owner, 'pending_key' => 'registration:'.$pharmacy->id,
                    'search_text' => implode(' ', [$pharmacy->name_ar, $pharmacy->name_en, $pharmacy->license_no]),
                    'proposed_data' => json_encode($proposed, JSON_THROW_ON_ERROR),
                    'submitted_at' => $pharmacy->created_at ?? now(),
                ]);
            }
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('review_requests');
    }
};
