<?php

namespace App\Http\Controllers;

use App\Enums\MembershipRole;
use App\Models\AccountDraft;
use App\Models\InventoryItem;
use App\Models\User;
use App\Support\PortalAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AccountDraftController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $role = PortalAccess::role($user);
        abort_unless(in_array($role, ['owner', 'customer'], true)
            && $request->input('account') === (string) $user->id, 403);
        $stock = $role === 'owner';
        $data = $request->validate([
            'slot' => ['required', $stock
                ? 'regex:/^stock\.(create|[1-9]\d{0,17}\.[1-9]\d{0,17})$/D'
                : 'regex:/^booking\.[1-9]\d{0,17}(\.[1-9]\d{0,17})?$/D'],
            'base' => ['present', 'nullable', 'uuid'],
            'version' => ['required', 'uuid', 'different:base'],
            'content' => ['present', 'nullable', 'array'],
        ]);
        $slot = $data['slot'];
        $content = $data['content'];
        $pharmacy = null;
        if ($content !== null) {
            abort_if(strlen(json_encode($content)) > 65536, 413);
            if ($stock) {
                $pharmacy = $this->validateStock($request, $slot);
            } else {
                $request->validate([
                    'content' => ['array:name,items,requestKey'],
                    'content.name' => ['nullable', 'string', 'max:255'],
                    'content.requestKey' => ['nullable', 'string', 'max:64'],
                    'content.items' => ['required', 'list', 'max:100'],
                    'content.items.*' => ['array:id,quantity,name'],
                    'content.items.*.id' => ['required', 'integer', 'min:1', 'distinct'],
                    'content.items.*.quantity' => ['required', 'integer', 'between:1,4294967295'],
                    'content.items.*.name' => ['nullable', 'string', 'max:255'],
                ]);
            }
        }

        return DB::transaction(function () use ($user, $data, $slot, $content, $pharmacy) {
            // Serialize creation as well as updates for this account, never across accounts.
            User::whereKey($user->id)->lockForUpdate()->firstOrFail(['id']);
            $query = AccountDraft::where('user_id', $user->id);
            $row = (clone $query)->where('slot', $slot)->first();
            if ($row && $row->version === $data['version']) {
                return response()->json(['version' => $row->version]);
            }
            if ($row?->version !== $data['base'] && ($row || $content !== null)) {
                return response()->json(['code' => 'draft_changed', 'version' => $row?->version], 409);
            }
            if ($content === null) {
                $row?->delete();
                return response()->json(['version' => null]);
            }
            if (! $row) {
                abort_if($query->count() >= 100, 422, 'Too many drafts.');
                $row = new AccountDraft();
                $row->user_id = $user->id;
                $row->slot = $slot;
            }
            $row->pharmacy_id = $pharmacy;
            $row->content = $content;
            $row->version = $data['version'];
            $row->save();

            return response()->json(['version' => $row->version]);
        });
    }

    private function validateStock(Request $request, string $slot): ?int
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
