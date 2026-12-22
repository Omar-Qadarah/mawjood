<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
use App\Models\ActiveIngredient;
use App\Models\Medicine;
use App\Support\DirectoryPageSize;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PublicMedicineDirectoryController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => 'nullable|string|max:100',
            'form' => 'nullable|string|max:100',
            'dispensing' => ['nullable', Rule::in(['prescription', 'otc'])],
            'in_stock' => 'nullable|boolean',
            'sort' => ['nullable', Rule::in(['asc', 'desc'])],
            'lang' => ['nullable', Rule::in(['ar', 'en'])],
            'page' => 'nullable|integer|min:1|max:1000000',
            'per_page' => ['nullable', 'integer', Rule::in(DirectoryPageSize::ACCEPTED)],
        ]);

        $catalog = Medicine::query()->publicCatalog();
        $forms = (clone $catalog)->whereNotNull('dosage_form')->distinct()->orderBy('dosage_form')->pluck('dosage_form');
        $date = today('Asia/Amman')->toDateString();
        $matches = $catalog
            ->when($filters['search'] ?? null, fn (Builder $query, string $search) => $query->matchingCatalogSearch($search))
            ->when($filters['form'] ?? null, fn (Builder $query, string $form) => $query->where('dosage_form', $form))
            ->when($filters['dispensing'] ?? null, fn (Builder $query, string $type) => $query->where('dispensing_class', $type === 'otc' ? '!=' : '=', 'prescription'))
            ->when($filters['in_stock'] ?? false, fn (Builder $query) => $query->whereHas('inventoryItems', fn (Builder $items) => $items->publicStock($date)))
            ->select(['id', 'pack_size', 'name_en', 'name_ar', 'dosage_form']);

        // Keep pack order and exact ingredient sets without hydrating the entire directory.
        $rows = Medicine::query()->fromSub($matches, 'packs')
            ->leftJoin('medicine_ingredients as mi', 'mi.medicine_id', '=', 'packs.id')
            ->select(['packs.*', 'mi.active_ingredient_id'])
            ->orderBy(isset($filters['sort']) ? (($filters['lang'] ?? 'ar') === 'ar' ? 'packs.name_ar' : 'packs.name_en') : 'packs.id', $filters['sort'] ?? 'asc')
            ->orderBy('packs.pack_size')->orderBy('packs.id')->orderBy('mi.id')
            ->toBase()->cursor();

        $groups = [];
        $pack = null;
        $ingredients = [];
        foreach ($rows as $row) {
            if ($pack && $row->id !== $pack->id) {
                $this->addPack($groups, $pack, $ingredients);
                $ingredients = [];
            }
            $pack = $row;
            if ($row->active_ingredient_id !== null) {
                $ingredients[] = $row->active_ingredient_id;
            }
        }
        if ($pack) {
            $this->addPack($groups, $pack, $ingredients);
        }

        $size = (int) ($filters['per_page'] ?? DirectoryPageSize::DEFAULT_SIZE);
        $last = max(1, (int) ceil(count($groups) / $size));
        $page = min($last, (int) ($filters['page'] ?? 1));
        $visible = array_slice(array_values($groups), ($page - 1) * $size, $size);
        $models = Medicine::query()->publicCatalog()->whereKey(array_merge(...array_column($visible, 'ids')))
            ->get()->keyBy('id');
        $ingredientIds = array_unique(array_merge(...array_column($visible, 'ingredients')));
        $names = ActiveIngredient::query()->whereKey($ingredientIds)->get(['id', 'name_ar', 'name_en'])->keyBy('id');

        $data = collect($visible)->map(function ($group) use ($models, $names) {
            $packs = $models->only($group['ids'])->values();
            $medicine = $packs->first();
            if (! $medicine) {
                return null;
            }

            return $medicine->only(['id', 'name_ar', 'name_en', 'dosage_form']) + [
                'ingredients' => collect($group['ingredients'])->map(fn ($id) => $names->get($id))->filter()->map->only(['name_ar', 'name_en'])->values(),
                'packs' => $packs->map(fn (Medicine $pack) => $pack->only(['id', 'strength_text', 'pack_size', 'pack_unit']) + [
                    'photo_url' => $pack->publicPackagePhotoUrl(),
                ])->values(),
            ];
        })->filter()->values();

        return response()->json(['data' => $data, 'meta' => [
            'forms' => $forms,
            'per_page' => $size,
            'per_page_options' => DirectoryPageSize::OPTIONS,
            'total' => count($groups),
            'current_page' => $page,
            'last_page' => $last,
        ]]);
    }

    private function addPack(array &$groups, object $pack, array $ingredients): void
    {
        $set = array_values(array_unique($ingredients));
        sort($set);
        $key = json_encode([$pack->name_en, $pack->name_ar, $pack->dosage_form, $set], JSON_THROW_ON_ERROR);
        $groups[$key] ??= ['ids' => [], 'ingredients' => $ingredients];
        $groups[$key]['ids'][] = $pack->id;
    }
}
