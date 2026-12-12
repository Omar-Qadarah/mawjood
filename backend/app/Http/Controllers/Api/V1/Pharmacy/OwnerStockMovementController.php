<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Http\Controllers\Controller;
use App\Support\AdminPageSize;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;

class OwnerStockMovementController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'pharmacy_id' => ['nullable', 'integer', 'min:1'],
            'inventory_item_id' => ['nullable', 'integer', 'min:1'],
        ]);

        // Include every later delta for the batch, including dispensing, when reconstructing its balance.
        $laterDelta = DB::table('inventory_movements as later')->selectRaw('COALESCE(SUM(later.quantity), 0)')
            ->whereColumn('later.batch_id', 'movement.batch_id')->whereColumn('later.id', '>', 'movement.id');
        $balanceAfter = '(CAST(batch.quantity_on_hand AS SIGNED) - ('.$laterDelta->toSql().'))';

        $ownedIds = $request->attributes->get('owner_pharmacy_ids');
        $movements = DB::table('inventory_movements as movement')
            ->join('inventory_batches as batch', 'batch.id', '=', 'movement.batch_id')
            ->join('inventory_items as item', 'item.id', '=', 'batch.inventory_item_id')
            ->join('medicines as medicine', 'medicine.id', '=', 'item.medicine_id')
            ->when($ownedIds,
                fn ($query) => $query->whereIn('item.pharmacy_id', $ownedIds),
                fn ($query) => $query->where('item.pharmacy_id', $filters['pharmacy_id']))
            ->when(isset($filters['inventory_item_id']), fn ($query) => $query->where('item.id', $filters['inventory_item_id']))
            ->whereIn('movement.type', ['receipt', 'adjustment', 'write_off'])
            ->select([
                'movement.id', 'movement.type', 'movement.created_at', 'batch.batch_no',
                'item.id as inventory_item_id', 'item.pharmacy_id', 'item.medicine_id',
                'medicine.name_en', 'medicine.name_ar', 'medicine.strength_text', 'medicine.pack_size', 'medicine.pack_unit',
            ])
            ->selectRaw($balanceAfter.' AS quantity_after, '.$balanceAfter.' - movement.quantity AS quantity_before')
            ->orderByDesc('movement.id')->paginate(AdminPageSize::fromRequest($request, 20))
            ->through(function (object $row): object {
                $row->quantity_before = (int) $row->quantity_before;
                $row->quantity_after = (int) $row->quantity_after;
                $row->created_at = Carbon::parse($row->created_at)->toISOString();
                return $row;
            });

        return response()->json($movements);
    }
}
