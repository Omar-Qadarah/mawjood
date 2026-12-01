<?php

use App\Models\Pharmacy;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const ACTION = 'pharmacy.updated_legacy';

    public function up(): void
    {
        DB::transaction(function (): void {
            DB::table('pharmacies')
                ->whereColumn('updated_at', '>', 'created_at')
                ->whereNotExists(function ($query): void {
                    $query->from('audit_logs')->where('subject_type', Pharmacy::class)
                        ->whereColumn('subject_id', 'pharmacies.id')
                        ->whereColumn('created_at', 'pharmacies.updated_at');
                })
                ->chunkById(100, function ($pharmacies): void {
                    DB::table('audit_logs')->insert($pharmacies->map(fn ($pharmacy) => [
                        'action' => self::ACTION,
                        'subject_type' => Pharmacy::class,
                        'subject_id' => $pharmacy->id,
                        'new_values' => json_encode(['name_en' => $pharmacy->name_en, 'status' => $pharmacy->status], JSON_THROW_ON_ERROR),
                        'created_at' => $pharmacy->updated_at,
                    ])->all());
                });
        });
    }

    public function down(): void
    {
        DB::table('audit_logs')->where('action', self::ACTION)->delete();
    }
};
