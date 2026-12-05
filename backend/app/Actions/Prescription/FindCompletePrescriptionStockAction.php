<?php

namespace App\Actions\Prescription;

use App\Models\InventoryItem;
use App\Models\Medicine;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class FindCompletePrescriptionStockAction
{
    public function execute(array $items): Collection
    {
        $lines = [];
        foreach ($items as $item) {
            $key = mb_strtolower($item['name'])."\0".Medicine::normalizePrescriptionStrength($item['strength']);
            $lines[$key] ??= ['name' => $item['name'], 'strength' => $item['strength'], 'quantity' => 0];
            $lines[$key]['quantity'] += (int) $item['quantity'];
            if ($lines[$key]['quantity'] > 4294967295) {
                throw ValidationException::withMessages(['items' => 'The combined package quantity is too large.']);
            }
        }
        $items = array_values($lines);

        $date = today('Asia/Amman')->toDateString();
        $candidates = null;

        foreach ($items as $index => $item) {
            $packagesByPharmacy = InventoryItem::query()
                ->publicStock($date)
                ->whereHas('medicine', fn (Builder $medicine) => $medicine
                    ->matchingPrescriptionName($item['name'])->matchingPrescriptionStrength($item['strength']))
                ->withMinimumAvailableQuantity($date, (int) $item['quantity'])
                ->when($candidates !== null, fn (Builder $query) => $query->whereIn('pharmacy_id', $candidates->keys()))
                ->orderBy('selling_price')->orderBy('id')->get()->groupBy('pharmacy_id');

            $candidates = $packagesByPharmacy->map(fn (Collection $packages, int $pharmacyId) => [
                ...($candidates?->get($pharmacyId) ?? []),
                $index => $packages,
            ]);

            if ($candidates->isEmpty()) {
                return $candidates;
            }
        }

        return $candidates->map(function (array $packagesByLine) use ($items): ?array {
            $lineByListing = [];
            foreach (array_keys($packagesByLine) as $line) {
                $visited = [];
                if (! $this->assignListing($line, $packagesByLine, $lineByListing, $visited)) {
                    return null;
                }
            }
            $listingByLine = array_flip($lineByListing);
            $pharmacy = $packagesByLine[0]->first()->pharmacy;

            return [
                'pharmacy' => $pharmacy->only(['id', 'name_en', 'name_ar', 'city', 'address']),
                'items' => array_map(fn (array $item, int $index) => [
                    ...$item,
                    'selected_listing_id' => $listingByLine[$index],
                    'packages' => $packagesByLine[$index],
                ], $items, array_keys($items)),
            ];
        })->filter()->sortBy([['pharmacy.name_en', 'asc'], ['pharmacy.id', 'asc']])->values();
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
