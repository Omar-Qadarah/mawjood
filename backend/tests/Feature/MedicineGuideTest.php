<?php

namespace Tests\Feature;

use App\Models\Medicine;
use App\Models\MedicineGuide;
use Database\Seeders\DemoMedicineSeeder;
use Database\Seeders\MedicineGuideSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MedicineGuideTest extends TestCase
{
    use RefreshDatabase;

    public function test_guides_only_attach_once_and_disappear_after_a_formulation_change(): void
    {
        $entries = json_decode(file_get_contents(database_path('seeders/data/medicine_guides.json')), true, flags: JSON_THROW_ON_ERROR);
        $this->seed(DemoMedicineSeeder::class);
        $fixture = Medicine::firstOrFail();
        foreach ($entries as $entry) {
            $copy = $fixture->replicate(['barcode', 'jfda_registration_no']);
            $copy->forceFill($entry['match'])->save();
            foreach (['ar', 'en'] as $language) {
                $this->assertNotEmpty($entry['content']['uses'][$language]);
                $this->assertNotEmpty($entry['content']['directions'][$language]);
            }
        }
        $this->seed(MedicineGuideSeeder::class);
        $existing = MedicineGuide::firstOrFail();
        $existing->update(['content' => ['editor' => 'preserve']]);
        $this->seed(MedicineGuideSeeder::class);
        $this->assertSame('preserve', $existing->fresh()->content['editor']);
        $this->assertSame(count($entries), MedicineGuide::count());
        $this->assertNull($fixture->guide);
        $item = Medicine::where($entries[0]['match'])->sole();
        $this->assertSame($entries[0]['content']['uses']['ar'], $item->guide->forPackage($item)['uses']['ar']);
        $this->getJson('/api/v1/medicines/catalog/'.$item->id)->assertOk()
            ->assertJsonPath('data.packs.0.guide.uses.en', $entries[0]['content']['uses']['en']);
        $item->strength_text = 'Changed';
        $this->assertNull($item->guide->forPackage($item));
    }
}
