<?php

namespace App\Http\Controllers;

use App\Actions\Account\SaveAccountDraft;
use App\Http\Requests\Api\V1\Inventory\StockDraftValidator;
use App\Support\PortalAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AccountDraftController extends Controller
{
    public function __construct(
        private readonly StockDraftValidator $stockRules,
    ) {}

    public function __invoke(Request $request, SaveAccountDraft $save): JsonResponse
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
                $pharmacy = $this->stockRules->validateStock($request, $slot);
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

        $result = $save->execute($user, $data, $pharmacy);

        return response()->json($result, isset($result['code']) ? 409 : 200);
    }
}
