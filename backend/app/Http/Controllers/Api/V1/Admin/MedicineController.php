<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Medicine\SaveMedicineAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\SaveMedicineRequest;
use App\Http\Resources\Api\V1\Admin\MedicineResource;
use App\Models\Medicine;
use App\Support\AdminPageSize;
use App\Support\AdminSearchPage;
use App\Support\AdminTableSort;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class MedicineController extends Controller
{
    private const FORM_GROUPS = [
        'tablet' => ['tablet', 'tablets', 'chewable tablet'],
        'capsule' => ['capsule', 'capsules'],
        'liquid' => ['liquid', 'syrup', 'suspension', 'solution', 'oral suspension', 'oral solution', 'drops', 'oral drops', 'elixir', 'emulsion'],
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'name' => ['sometimes', 'string', 'max:100'],
            'catalog_status' => ['nullable', 'string', 'max:20'],
            'catalog_visibility' => ['nullable', 'in:listed,unlisted'],
            'view' => ['sometimes', 'in:table'],
            'form_group' => ['nullable', 'in:tablet,capsule,liquid,other'],
        ]);
        $medicines = Medicine::with([
            'ingredients' => fn ($query) => $query->orderBy('id'),
            'ingredients.activeIngredient',
        ]);

        if (isset($filters['name'])) {
            $pattern = '%'.strtr($filters['name'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
            $medicines->where(fn ($names) => $names->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
        }

        if (isset($filters['search'])) {
            $medicines->matchingCatalogSearch($filters['search']);
        }

        if (isset($filters['catalog_status'])) {
            $medicines->where('catalog_status', $filters['catalog_status']);
        }

        if (($filters['catalog_visibility'] ?? null) === 'listed') {
            $medicines->publicCatalog();
        } elseif (($filters['catalog_visibility'] ?? null) === 'unlisted') {
            $medicines->whereNotIn('catalog_status', Medicine::PUBLIC_CATALOG_STATUSES);
        }

        if (isset($filters['form_group'])) {
            $form = DB::raw('LOWER(TRIM(dosage_form))');
            $group = $filters['form_group'];
            if ($group === 'other') {
                $medicines->whereNotIn($form, array_merge(...array_values(self::FORM_GROUPS)));
            } else {
                $medicines->whereIn($form, self::FORM_GROUPS[$group]);
            }
        }

        $medicines = AdminTableSort::apply($request, $medicines, [
            'name' => 'name_en', 'name_ar' => 'name_ar', 'strength' => 'strength_text', 'package' => 'pack_size', 'status' => 'catalog_status',
            'price' => 'official_price',
        ]);

        $compact = ($filters['view'] ?? null) === 'table';
        if ($compact) {
            $medicines->select(['id', 'name_en', 'name_ar', 'strength_text', 'pack_size', 'pack_unit', 'catalog_status']);
        }
        $page = AdminSearchPage::paginate(
            $medicines->orderBy('name_en')->orderBy('id'),
            AdminPageSize::fromRequest($request, 10),
            isset($filters['search']) || isset($filters['name']),
        );
        $rows = MedicineResource::collection($page);

        return $compact ? $rows : $rows->additional([
            'meta' => ['catalog_statuses' => Medicine::query()->distinct()->orderBy('catalog_status')->pluck('catalog_status')],
        ]);
    }

    public function show(Medicine $medicine): MedicineResource
    {
        return MedicineResource::make($medicine->load([
            'ingredients' => fn ($query) => $query->orderBy('id'),
            'ingredients.activeIngredient',
        ]));
    }

    public function packagePhoto(Medicine $medicine): StreamedResponse
    {
        $path = $medicine->package_photo_path;
        $disk = Storage::disk('local');
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function store(SaveMedicineRequest $request, SaveMedicineAction $action): JsonResponse
    {
        return $this->show($action->execute(new Medicine, $request->validated(), $request->user()))
            ->response()->setStatusCode(201);
    }

    public function update(SaveMedicineRequest $request, Medicine $medicine, SaveMedicineAction $action): MedicineResource
    {
        return $this->show($action->execute($medicine, $request->validated(), $request->user()));
    }

    public function destroy(Request $request, Medicine $medicine): Response
    {
        try {
            $photoPath = DB::transaction(function () use ($medicine, $request): ?string {
                $medicine = Medicine::query()->lockForUpdate()->findOrFail($medicine->getKey());
                abort_if($medicine->inventoryItems()->exists(), 409, 'This medicine package has pharmacy inventory. Its catalog record must be kept.');
                $previous = AuditActivity::snapshot($medicine);
                $medicine->ingredients()->delete();
                $medicine->delete();
                AuditActivity::record($request->user(), $medicine, 'medicine.deleted', $previous, null);

                return $medicine->package_photo_path;
            }, attempts: 3);
        } catch (QueryException $exception) {
            if (($exception->errorInfo[1] ?? null) !== 1451) {
                throw $exception;
            }

            abort(409, 'This medicine package has related stock records. Its catalog record must be kept.');
        }

        if ($photoPath) {
            Storage::disk('local')->delete($photoPath);
        }

        return response()->noContent();
    }
}
