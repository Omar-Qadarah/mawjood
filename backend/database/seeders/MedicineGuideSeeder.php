<?php

namespace Database\Seeders;

use App\Models\Medicine;
use App\Models\MedicineGuide;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class MedicineGuideSeeder extends Seeder
{
    public function run(): void
    {
        $entries = json_decode(file_get_contents(__DIR__.'/data/medicine_guides.json'), true, flags: JSON_THROW_ON_ERROR);
        DB::transaction(function () use ($entries): void {
            $count = 0;
            $extended = 0;
            foreach ($entries as $entry) {
                $medicine = Medicine::where($entry['match'])->with('ingredients')->first();
                if (! $medicine) {
                    continue;
                }
                $guide = MedicineGuide::firstOrCreate(['medicine_id' => $medicine->id], [
                    'package_key' => MedicineGuide::packageKey($medicine),
                    'content' => $entry['content'],
                ]);
                if ($guide->wasRecentlyCreated) {
                    ++$count;
                } elseif ($guide->forPackage($medicine) !== null && array_diff_key($entry['content'], $guide->content)) {
                    $guide->update(['content' => $guide->content + $entry['content']]);
                    ++$extended;
                }
            }
            $this->command?->info("Added {$count} medicine guides. Extended {$extended} guides without overwriting existing fields.");
        });
    }
}
