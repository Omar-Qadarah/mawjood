<?php

namespace App\Http\Requests\Api\V1\Inventory;

use App\Enums\MembershipRole;
use App\Models\InventoryItem;
use Illuminate\Http\Request;

final class StockDraftValidator
{
    public function validateStock(Request $request, string $slot): ?int
    {
        $create = $slot === 'stock.create';
        $fields = ['kind', 'batchId', 'snapshot', 'price', 'quantity', 'code', 'cost', 'listed',
            'medicine', 'pharmacy', 'search', 'expiry', 'movement'];
        $rules = [
            'content' => ['array:'.implode(',', $fields)],
            'content.kind' => ['required', $create ? 'in:create' : 'in:price,status,batch'],
            'content.batchId' => ['nullable', 'integer', 'min:1'],
            'content.pharmacy' => ['nullable', 'integer', 'min:1'],
            'content.snapshot' => ['required', 'string', 'max:512'],
            'content.movement' => ['nullable', 'array:signature,key,uncertain'],
            'content.movement.signature' => ['nullable', 'string'],
            'content.movement.key' => ['nullable', 'uuid'],
            'content.movement.uncertain' => ['boolean'],
        ];
        foreach (['price', 'quantity', 'code', 'cost', 'listed', 'medicine', 'search', 'expiry'] as $key) {
            $rules['content.'.$key] = ['nullable', 'string', 'max:512'];
        }
        $request->validate($rules);
        $parts = explode('.', $slot);
        $id = $create ? $request->input('content.pharmacy') : $parts[1];
        if ($id !== null) {
            abort_unless($request->user()->memberships()->where('role', MembershipRole::Owner->value)
                ->where('is_active', true)->where('pharmacy_id', $id)->exists(), 403);
        }
        if (! $create) {
            abort_unless(InventoryItem::whereKey($parts[2])->where('pharmacy_id', $id)->exists(), 403);
        }

        return $id === null ? null : (int) $id;
    }
}
