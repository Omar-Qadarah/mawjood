<?php

namespace Database\Seeders;

use App\Enums\InventoryBatchStatus;
use App\Enums\PharmacyStatus;
use App\Enums\PlatformRole;
use App\Models\InsuranceCompany;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DemoSearchStockSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local') || DB::connection()->getDatabaseName() !== 'mawjood_verified_20261130') {
            throw new RuntimeException('Search stock fixtures are limited to the local verified demo database.');
        }

        $sites = [
            ['Amman', 31.957, 35.865, '00:00', '24:00', 'Demo Health Cover',
                ['Panadol Extra Tablet', 'Panadol Tablet', 'Brufen Tablet', 'Aspirin Protect Tablet', 'Zyrtec Tablet',
                    'Claritine Tablet', 'Gasec Capsule', 'Controloc Tablet', 'Glucophage Tablet', 'Amoxil Capsule']],
            ['Irbid', 32.556, 35.846, '00:00', '24:00', 'Demo Family Cover',
                ['Panadol Tablet', 'Brufen Tablet', 'Augmentin Tablet', 'Zomax Tablet', 'Norvasc Capsule',
                    'Lipitor Tablet', 'Ventolin Evohaler', 'Remedol Suspension', 'Canesten Cream', 'Alfacort Cream']],
            ['Zarqa', 32.072, 36.09, '08:00', '12:00', null,
                ['Panadol Tablet', 'Zyrtec Tablet', 'Brufen Suspension', 'Glucophage XR Tablet',
                    'Amoxil Forte Suspension', 'Augmentin Suspension', 'Crestor Tablet', 'Nexium Tablet']],
            ['Aqaba', 29.53, 35.006, '00:00', '24:00', 'Demo Health Cover',
                ['Panadol Tablet', 'Ventolin Evohaler', 'Aerius Tablet', 'Telfast Tablet', 'Voltaren Emulgel',
                    'Fucidin Cream', 'Adol Suspension', 'Buscopan Tablet']],
            ['Madaba', 31.716, 35.794, '08:00', '20:00', 'Demo Family Cover',
                ['Panadol Tablet', 'Amoxil Capsule', 'Zinnat Tablet', 'Otrivin Metered Dose Nasal Spray',
                    'Euthyrox Tablet', 'Bisolvon Tablets', 'Diflucan Capsules', 'Fenistil Gel', 'Zovirax Cream']],
        ];
        $unavailable = ['Bepanthen Cream', 'Betadine Antiseptic Solution'];
        $names = collect($sites)->pluck(6)->flatten()->merge($unavailable)->unique()->values();
        $medicines = Medicine::query()->publicCatalog()->whereIn('name_en', $names)->get()->keyBy('name_en');
        $actor = User::where('platform_role', PlatformRole::Admin)->where('is_active', true)->oldest('id')->firstOrFail();
        if ($medicines->count() !== $names->count()) {
            throw new RuntimeException('Some packages required by the search demo are missing.');
        }

        DB::transaction(function () use ($sites, $unavailable, $medicines, $actor): void {
            $receivedAt = now();
            $days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
            foreach ($sites as $siteIndex => [$city, $latitude, $longitude, $opens, $closes, $insurer, $packages]) {
                $pharmacy = Pharmacy::where('license_no', 'MW-SEARCH-DEMO-'.strtoupper($city))->lockForUpdate()->first();
                if (! $pharmacy) {
                    $pharmacy = new Pharmacy([
                        'license_no' => 'MW-SEARCH-DEMO-'.strtoupper($city), 'name_en' => $city.' Search Demo Pharmacy',
                        'name_ar' => 'صيدلية البحث التجريبية - '.$city, 'city' => $city, 'governorate' => $city,
                        'address' => 'Demo location, '.$city, 'latitude' => $latitude, 'longitude' => $longitude,
                        'opening_hours' => array_map(fn ($day) => ['day' => $day, 'opens_at' => $opens, 'closes_at' => $closes], $days),
                    ]);
                    $pharmacy->status = PharmacyStatus::Active;
                    $pharmacy->save();
                }
                DemoPharmacyOwner::ensure($pharmacy);

                if ($insurer) {
                    $company = InsuranceCompany::firstOrCreate(['name' => $insurer], ['is_active' => true]);
                    $pharmacy->insuranceCompanies()->syncWithoutDetaching([$company->id]);
                }

                foreach ([...$packages, $unavailable[$siteIndex % count($unavailable)]] as $index => $name) {
                    $medicine = $medicines[$name];
                    $price = $medicine->official_price ?? '3.000';
                    $item = $pharmacy->inventoryItems()->firstOrCreate(['medicine_id' => $medicine->id], [
                        'selling_price' => $price, 'is_listed' => true, 'stock_verified_at' => $receivedAt,
                    ]);
                    if (in_array($name, $unavailable, true)) {
                        continue;
                    }

                    $batch = $item->batches()->firstOrCreate(['batch_no' => 'MW-SEARCH-DEMO-'.$item->id], [
                        'quantity_on_hand' => $index % 5 === 0 ? 3 : 8 + ($index * 3 + $siteIndex) % 24,
                        'quantity_held' => 0, 'expiry_date' => $receivedAt->copy()->addMonths(9 + $index % 8)->toDateString(),
                        'status' => InventoryBatchStatus::Active,
                        'purchase_unit_cost' => number_format((float) $price * 0.72, 3, '.', ''),
                        'purchase_currency' => $medicine->currency,
                    ]);
                    if ($batch->wasRecentlyCreated) {
                        DB::table('inventory_movements')->insert([
                            'batch_id' => $batch->id, 'type' => 'receipt', 'quantity' => $batch->quantity_on_hand,
                            'reason' => 'Search demo opening stock', 'reference' => $batch->batch_no,
                            'created_by' => $actor->id, 'created_at' => $receivedAt,
                        ]);
                    }
                }
            }
        }, attempts: 3);
    }
}
