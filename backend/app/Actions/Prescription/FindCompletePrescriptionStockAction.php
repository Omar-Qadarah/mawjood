<?php

namespace App\Actions\Prescription;

use App\Actions\Medicine\InterpretMedicineSearchAction;
use App\Actions\Medicine\ResolveMedicineSearchName;
use App\Models\InventoryItem;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Client\HttpClientException;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class FindCompletePrescriptionStockAction
{
    public function __construct(
        private InterpretMedicineSearchAction $interpret,
        private ResolveMedicineSearchName $resolve,
    ) {}

    public function execute(array $items, array $excludePharmacyIds = [], bool $includePartial = false): array
    {
        $lines = [];
        foreach ($items as $item) {
            $strength = $item['strength'] ?? '';
            $key = mb_strtolower($item['name'])."\0".Medicine::normalizePrescriptionStrength($strength);
            $lines[$key] ??= ['name' => $item['name'], 'strength' => $strength, 'quantity' => 0];
            $lines[$key]['quantity'] += (int) $item['quantity'];
            if ($lines[$key]['quantity'] > 4294967295) {
                throw ValidationException::withMessages(['items' => 'The combined package quantity is too large.']);
            }
        }
        $items = array_values($lines);

        $date = today('Asia/Amman')->toDateString();
        $candidates = [];
        $searchNames = [];

        foreach ($items as $index => $item) {
            $name = $item['name'];
            $catalog = Medicine::query()->publicCatalog()->matchingPrescriptionName($name);
            $searchName = $searchNames[$name] ??= $catalog->exists() ? $name : $this->correctName($name);
            $catalog = Medicine::query()->publicCatalog()->matchingPrescriptionName($searchName);
            $strengthMismatch = $item['strength'] !== '' && (clone $catalog)->exists()
                && ! $catalog->matchingPrescriptionStrength($item['strength'])->exists();
            $items[$index]['suggested_name'] = $searchName === $name ? null : $searchName;
            $items[$index]['strength_mismatch'] = $strengthMismatch;

            $packagesByPharmacy = InventoryItem::query()
                ->publicStock($date)
                ->whereNotIn('pharmacy_id', $excludePharmacyIds)
                ->whereHas('medicine', fn (Builder $medicine) => $medicine
                    ->publicCatalog()->matchingPrescriptionName($searchName)
                    ->when($item['strength'] !== '' && ! $strengthMismatch,
                        fn (Builder $query) => $query->matchingPrescriptionStrength($item['strength'])))
                ->orderBy('selling_price')->orderBy('id')->get()->groupBy('pharmacy_id');

            foreach ($packagesByPharmacy as $pharmacyId => $packages) {
                $candidates[$pharmacyId][$index] = $packages;
            }
        }

        $matches = collect($candidates)->map(function (array $packagesByLine) use ($items): array {
            $eligible = [];
            foreach ($items as $index => $item) {
                $eligible[$index] = ($packagesByLine[$index] ?? collect())
                    ->filter(fn (InventoryItem $listing) => $listing->available_quantity >= $item['quantity'])->values();
            }

            $lineByListing = [];
            foreach (array_keys($items) as $line) {
                $visited = [];
                $this->assignListing($line, $eligible, $lineByListing, $visited);
            }

            $listingByLine = array_flip($lineByListing);
            $matched = count($listingByLine);
            $complete = $matched === count($items);
            if (! $complete) {
                $unfilledLines = array_diff(array_keys($items), array_keys($listingByLine));
                $partialOptions = $eligible;
                foreach ($unfilledLines as $line) {
                    $partialOptions[$line] = ($packagesByLine[$line] ?? collect())->sortByDesc('available_quantity');
                }

                // Preserve the fully covered lines while finding a different listing for each partial line.
                foreach ($unfilledLines as $line) {
                    $visited = [];
                    $this->assignListing($line, $partialOptions, $lineByListing, $visited);
                }
                $listingByLine = array_flip($lineByListing);
            }
            $pharmacy = reset($packagesByLine)->first()->pharmacy;

            return [
                'pharmacy' => $pharmacy->only(['id', 'name_en', 'name_ar', 'city', 'address']),
                'matched_lines' => $matched,
                'items' => array_map(fn (array $item, int $index) => [
                    ...$item,
                    'selected_listing_id' => $item['strength'] !== '' && ! $item['strength_mismatch'] && $item['suggested_name'] === null
                        ? ($listingByLine[$index] ?? null) : null,
                    'available_quantity' => (int) ($packagesByLine[$index] ?? collect())->max('available_quantity'),
                    'packages' => $complete ? $eligible[$index] : ($packagesByLine[$index] ?? collect()),
                ], $items, array_keys($items)),
            ];
        });

        $completeMatches = $matches->where('matched_lines', count($items));
        $results = ! $includePartial && $completeMatches->isNotEmpty() ? $completeMatches : $matches;

        return [
            'type' => $completeMatches->isNotEmpty() ? 'complete' : ($matches->isNotEmpty() ? 'partial' : 'none'),
            'pharmacies' => $results->sortBy([
                ['matched_lines', 'desc'], ['pharmacy.name_en', 'asc'], ['pharmacy.id', 'asc'],
            ])->values(),
        ];
    }

    private function correctName(string $name): string
    {
        // Check for a plausible spelling in the public catalog before calling the local model.
        $nearby = $this->resolve->execute($name, $name);
        if ($nearby === null || ! Medicine::query()->publicCatalog()->matchingPrescriptionName($nearby)->exists()) {
            return $name;
        }

        try {
            $term = $this->interpret->execute($name, config('services.ollama.prescription_name_model'), timeout: 2)['term'];
        } catch (HttpClientException|RuntimeException) {
            return $nearby;
        }

        $suggestion = $term === null ? null : $this->resolve->execute($term, $name);

        return $suggestion !== null && Medicine::query()->publicCatalog()->matchingPrescriptionName($suggestion)->exists()
            ? $suggestion : $nearby;
    }

    private function assignListing(int $line, array $packagesByLine, array &$lineByListing, array &$visited): bool
    {
        foreach ($packagesByLine[$line] as $package) {
            $listing = $package->id;
            if (isset($visited[$listing])) {
                continue;
            }

            $visited[$listing] = true;
            // One listing per reviewed line, so the same stock cannot be counted twice.
            if (! isset($lineByListing[$listing]) || $this->assignListing($lineByListing[$listing], $packagesByLine, $lineByListing, $visited)) {
                $lineByListing[$listing] = $line;

                return true;
            }
        }

        return false;
    }
}
