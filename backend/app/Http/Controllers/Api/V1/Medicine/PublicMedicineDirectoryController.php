<?php

namespace App\Http\Controllers\Api\V1\Medicine;

use App\Http\Controllers\Controller;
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
        $groups = $catalog
            ->when($filters['search'] ?? null, fn (Builder $query, string $search) => $query->matchingCatalogSearch($search))
            ->when($filters['form'] ?? null, fn (Builder $query, string $form) => $query->where('dosage_form', $form))
            ->when($filters['dispensing'] ?? null, fn (Builder $query, string $type) => $query->where('dispensing_class', $type === 'otc' ? '!=' : '=', 'prescription'))
            ->when($filters['in_stock'] ?? false, fn (Builder $query) => $query->whereHas('inventoryItems', fn (Builder $items) => $items->publicStock($date)))
            ->with('ingredients.activeIngredient')
            ->orderBy(isset($filters['sort']) ? (($filters['lang'] ?? 'ar') === 'ar' ? 'name_ar' : 'name_en') : 'id', $filters['sort'] ?? 'asc')
            ->orderBy('pack_size')->orderBy('id')->get()
            ->groupBy(fn (Medicine $pack) => json_encode([
                $pack->name_en,
                $pack->name_ar,
                $pack->dosage_form,
                $pack->ingredients->pluck('active_ingredient_id')->unique()->sort()->values()->all(),
            ], JSON_THROW_ON_ERROR))->values();

        $size = (int) ($filters['per_page'] ?? DirectoryPageSize::DEFAULT_SIZE);
        $last = max(1, (int) ceil($groups->count() / $size));
        $page = min($last, (int) ($filters['page'] ?? 1));
        $data = $groups->forPage($page, $size)->values()->map(function ($packs) {
            $medicine = $packs->first();

            return $medicine->only(['id', 'name_ar', 'name_en', 'dosage_form']) + [
                'ingredients' => $medicine->ingredients->pluck('activeIngredient')->filter()->map->only(['name_ar', 'name_en'])->values(),
                'packs' => $packs->map(fn (Medicine $pack) => $pack->only(['id', 'strength_text', 'pack_size', 'pack_unit']) + [
                    'photo_url' => $pack->publicPackagePhotoUrl(),
                ])->values(),
            ];
        });

        return response()->json(['data' => $data, 'meta' => [
            'forms' => $forms,
            'per_page' => $size,
            'per_page_options' => DirectoryPageSize::OPTIONS,
            'total' => $groups->count(),
            'current_page' => $page,
            'last_page' => $last,
        ]]);
    }
}

