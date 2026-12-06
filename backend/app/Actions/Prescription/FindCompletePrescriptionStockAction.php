<?php

namespace App\Actions\Prescription;

use App\Models\InventoryItem;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Validation\ValidationException;

class FindCompletePrescriptionStockAction
{
    public function execute(array $items, array $excludePharmacyIds = []): array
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

        foreach ($items as $index => $item) {
            $packagesByPharmacy = InventoryItem::query()
                ->publicStock($date)
                ->whereNotIn('pharmacy_id', $excludePharmacyIds)
                ->whereHas('medicine', fn (Builder $medicine) => $medicine
                    ->matchingPrescriptionName($item['name'])
                    ->when($item['strength'] !== '', fn (Builder $query) => $query->matchingPrescriptionStrength($item['strength'])))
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
                    'selected_listing_id' => $item['strength'] !== '' ? ($listingByLine[$index] ?? null) : null,
                    'available_quantity' => (int) ($packagesByLine[$index] ?? collect())->max('available_quantity'),
                    'packages' => $complete ? $eligible[$index] : ($packagesByLine[$index] ?? collect()),
                ], $items, array_keys($items)),
            ];
        });

        $completeMatches = $matches->where('matched_lines', count($items));
        $results = $completeMatches->isNotEmpty() ? $completeMatches : $matches;

        return [
            'type' => $completeMatches->isNotEmpty() ? 'complete' : ($matches->isNotEmpty() ? 'partial' : 'none'),
            'pharmacies' => $results->sortBy([
                ['matched_lines', 'desc'], ['pharmacy.name_en', 'asc'], ['pharmacy.id', 'asc'],
            ])->values(),
        ];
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
