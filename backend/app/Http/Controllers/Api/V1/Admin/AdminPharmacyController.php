<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\RecordPharmacyActivityAction;
use App\Actions\Pharmacy\SavePharmacyAction;
use App\Actions\Pharmacy\StagePharmacyReviewPhotos;
use App\Enums\PharmacyStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\StorePharmacyRequest;
use App\Http\Requests\Api\V1\Admin\UpdatePharmacyRequest;
use App\Http\Resources\Api\V1\Admin\AdminPharmacyResource;
use App\Models\Pharmacy;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use App\Support\AmmanDates;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AdminPharmacyController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'governorate' => ['sometimes', Rule::in(array_keys(config('jordan')))],
            'city' => ['sometimes', 'string', 'max:100'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'status' => ['sometimes', Rule::enum(PharmacyStatus::class)],
        ]);

        $pharmacies = Pharmacy::query()
            ->with('latestRegistrationReview')
            ->withCount('memberships')
            ->when(isset($filters['name']), function ($query) use ($filters): void {
                $pattern = '%'.strtr($filters['name'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->where(fn ($names) => $names->whereRaw("name_en LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("name_ar LIKE ? ESCAPE '!'", [$pattern]));
            })
            ->searchDirectory($filters['search'] ?? null)
            ->when($filters['governorate'] ?? null, fn ($query, string $governorate) => $query->where('governorate', $governorate))
            ->when($filters['city'] ?? null, fn($query, string $city) => $query->where('city', $city))
            ->when($filters['status'] ?? null, fn($query, string $status) => $query->where('status', $status));

        AmmanDates::filter($pharmacies, 'pharmacies.created_at', $filters);

        $pharmacies = AdminTableSort::apply($request, $pharmacies, [
            'name' => 'name_en', 'name_ar' => 'name_ar', 'license' => 'license_no', 'governorate' => 'governorate',
            'city' => 'city', 'status' => 'status', 'members' => 'memberships_count',
        ])->latest()->orderByDesc('id')->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString();

        return AdminPharmacyResource::collection($pharmacies);
    }

    public function store(StorePharmacyRequest $request, SavePharmacyAction $action, StagePharmacyReviewPhotos $photos): JsonResponse
    {
        $pharmacy = $photos->execute($request->validated(), fn (array $fields) => $action->execute(new Pharmacy(), $fields, $request->user()));
        $pharmacy->loadCount('memberships');

        return AdminPharmacyResource::make($pharmacy)
            ->response()
            ->setStatusCode(201);
    }

    public function show(Pharmacy $pharmacy): AdminPharmacyResource
    {
        return AdminPharmacyResource::make($pharmacy->loadCount('memberships')->load(['memberships.user', 'acceptedInsurers', 'latestRegistrationReview']));
    }

    public function photo(Pharmacy $pharmacy, string $photo): StreamedResponse
    {
        $path = $pharmacy->photoPath($photo);
        $disk = Storage::disk('local');
        abort_unless($path && $disk->exists($path), 404);

        return $disk->response($path, null, [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function update(
        UpdatePharmacyRequest $request,
        Pharmacy $pharmacy,
        SavePharmacyAction $action,
        StagePharmacyReviewPhotos $photos,
    ): AdminPharmacyResource {
        $updated = $photos->execute($request->validated(), fn (array $fields) => $action->execute($pharmacy, $fields, $request->user()));

        return AdminPharmacyResource::make($updated->loadCount('memberships'));
    }

    public function destroy(Request $request, Pharmacy $pharmacy, RecordPharmacyActivityAction $activity): JsonResponse
    {
        try {
            DB::transaction(function () use ($request, $pharmacy, $activity): void {
                $pharmacy = Pharmacy::query()->lockForUpdate()->findOrFail($pharmacy->id);
                $previous = AuditActivity::snapshot($pharmacy);
                $pharmacy->delete();
                $activity->execute($request->user(), $pharmacy, 'pharmacy.deleted', $previous);
            });
        } catch (QueryException $exception) {
            if ((int) ($exception->errorInfo[1] ?? 0) !== 1451) {
                throw $exception;
            }

            abort(409, 'This pharmacy has memberships or operational records. Suspend it to preserve them.');
        }

        return response()->json(['message' => 'Pharmacy deleted.']);
    }
}
