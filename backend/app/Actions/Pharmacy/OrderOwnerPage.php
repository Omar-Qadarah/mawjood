<?php

namespace App\Actions\Pharmacy;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

final class OrderOwnerPage
{
    public static function apply(Builder $rows, Request $request, bool $inventory): void
    {
        $options = $request->validate([
            'term' => ['nullable', 'string', 'max:500'],
            'column' => ['nullable', Rule::in($inventory ? ['medicine', 'available', 'pharmacy']
                : ['reservation', 'status', 'region', 'total', 'payment'])],
            'descending' => ['sometimes', 'boolean'],
            'locale' => ['sometimes', 'in:ar,en'],
            'ranks' => ['sometimes', 'array', 'max:32'],
            'ranks.*' => ['string', 'max:50'],
            'availability' => ['sometimes', 'in:out,low,available,paused'],
        ]);
        if (isset($options['term'])) {
            self::search($rows, $options['term'], $inventory);
        }
        if ($inventory && isset($options['availability'])) {
            $rows->stockState($options['availability'], today('Asia/Amman')->toDateString());
        }

        $column = $options['column'] ?? '';
        $direction = $request->boolean('descending') ? 'desc' : 'asc';
        $name = ($options['locale'] ?? 'en') === 'ar' ? 'COALESCE(NULLIF(name_ar, \'\'), name_en)' : 'name_en';
        if (!$inventory && $column === '') {
            $rows->reorder()->latest('created_at')->latest('id');

            return;
        }
        if ($column !== 'payment') {
            $rows->reorder();
        }
        if (($options['locale'] ?? 'en') === 'ar' && in_array($column, ['medicine', 'pharmacy'], true)) {
            // Arabic labels precede Latin fallback names in the Arabic interface.
            $source = $column === 'medicine'
                ? 'medicines WHERE medicines.id = inventory_items.medicine_id'
                : 'pharmacies WHERE pharmacies.id = inventory_items.pharmacy_id';
            $rows->orderByRaw("(SELECT CASE WHEN TRIM($name) REGEXP '^[ء-ي]' THEN 0 ELSE 1 END FROM $source) $direction");
        }
        if ($column === 'available') {
            $rows->orderByRaw("IF(is_listed, available_quantity, 0) $direction");
        } elseif ($column === 'medicine') {
            $rows->orderByRaw("(SELECT CONCAT_WS(' ', $name, strength_text, pack_size, pack_unit) FROM medicines WHERE medicines.id = inventory_items.medicine_id) $direction");
        } elseif ($column === 'pharmacy') {
            $rows->orderByRaw("(SELECT $name FROM pharmacies WHERE pharmacies.id = inventory_items.pharmacy_id) $direction");
        } elseif ($column === 'reservation') {
            $rows->orderBy('code', $direction);
        } elseif ($column === 'total') {
            $rows->orderByRaw("COALESCE(subtotal + service_fee, (SELECT SUM(quantity * unit_price) FROM reservation_items WHERE reservation_id = reservations.id), 0) $direction");
        } elseif (in_array($column, ['status', 'region'], true) && !empty($options['ranks'])) {
            $field = $column === 'status' ? 'status' : '(SELECT governorate FROM pharmacies WHERE pharmacies.id = reservations.pharmacy_id)';
            $ranks = array_values($options['ranks']);
            $marks = implode(',', array_fill(0, count($ranks), '?'));
            $rows->orderByRaw("FIELD($field, $marks) $direction", $ranks);
        }
        if ($request->boolean('all_owned')) {
            $rows->orderByRaw('(SELECT name_en FROM pharmacies WHERE pharmacies.id = pharmacy_id)')->orderBy('pharmacy_id');
        }
        $rows->orderBy('id', $inventory ? 'asc' : 'desc');
    }

    private static function search(Builder $rows, string $term, bool $inventory): void
    {
        $escape = static fn ($text) => '%'.strtr($text, ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
        $ref = preg_replace('/^#/', '', $term);
        $like = $escape($term);
        $rows->where(function (Builder $q) use ($inventory, $ref, $escape, $like): void {
            if ($ref !== '') {
                $q->whereRaw("id LIKE ? ESCAPE '!'", [$escape($ref)]);
                if (!$inventory) {
                    $q->orWhereRaw("code LIKE ? ESCAPE '!'", [$escape($ref)]);
                }
            }
            $q->orWhereHas($inventory ? 'medicine' : 'items.inventoryItem.medicine', function (Builder $medicine) use ($inventory, $like): void {
                $medicine->whereRaw("(name_en LIKE ? ESCAPE '!' OR name_ar LIKE ? ESCAPE '!')", [$like, $like]);
                if ($inventory) {
                    $medicine->orWhereRaw("CONCAT_WS(' · ', NULLIF(strength_text,''), CONCAT_WS(' ',pack_size,pack_unit)) LIKE ? ESCAPE '!'", [$like])
                        ->orWhereHas('ingredients.activeIngredient', fn (Builder $ingredient) => $ingredient
                            ->whereRaw("(name_en LIKE ? ESCAPE '!' OR name_ar LIKE ? ESCAPE '!')", [$like, $like]));
                }
            });
        });
    }
}
