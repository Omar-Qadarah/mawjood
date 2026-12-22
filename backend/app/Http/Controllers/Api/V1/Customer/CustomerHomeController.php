<?php

namespace App\Http\Controllers\Api\V1\Customer;

use App\Models\Governorate;
use App\Models\Medicine;
use App\Models\Pharmacy;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CustomerHomeController
{
    public function __invoke(Request $request): JsonResponse
    {
        $request->validate(['shelf' => ['sometimes', 'boolean']]);
        $governorateRows = Governorate::query()
            ->select(['code', 'name_ar', 'name_en', 'latitude', 'longitude', 'home_order', 'tour_order', 'map_bounds', 'photo_credit', 'photo_pharmacy_id'])
            ->selectRaw('photo_data IS NOT NULL AS has_photo')->orderBy('name_en')->get();
        $pharmacies = Pharmacy::query()->select(['id', 'governorate', 'name_ar', 'name_en', 'cover_photo_path', 'profile_photo_path'])
            ->searchable()->whereIn('governorate', $governorateRows->modelKeys())
            ->withCustomerRating()->orderByDesc('average_score')->orderByDesc('rating_count')->orderBy('id')->get()->groupBy('governorate');

        $governorates = $governorateRows->map(function (Governorate $item) use ($pharmacies) {
            $ranked = $pharmacies->get($item->code, collect());
            $first = $ranked->first();
            $selected = $first?->rating_count > 0 ? $first
                : ($ranked->firstWhere('id', $item->photo_pharmacy_id) ?? $first);

            return [
                'id' => $item->code,
                'name_ar' => $item->name_ar,
                'name_en' => $item->name_en,
                'point' => [$item->latitude, $item->longitude],
                'bounds' => $item->map_bounds,
                'home_order' => $item->home_order,
                'tour_order' => $item->tour_order,
                'pharmacy' => $selected ? [
                    'id' => $selected->id,
                    'name_ar' => $selected->name_ar,
                    'name_en' => $selected->name_en,
                    'rating' => $selected->average_score === null ? null : round((float) $selected->average_score, 1),
                    'rating_count' => (int) $selected->rating_count,
                    'url' => route('customer.pharmacies.profile', ['pharmacy' => $selected->id], absolute: false),
                ] : null,
            ] + $this->galleryPhoto($item, $selected);
        });

        return response()->json(['data' => [
            'governorates' => $governorates,
            'medicines' => $this->medicines($request->boolean('shelf')),
        ]])->header('Cache-Control', 'no-store');
    }

    private function medicines(bool $shelf): array
    {
        $query = Medicine::query()->publicCatalog();
        if ($shelf) {
            $query->where(function (Builder $packs) {
                $packs->whereNotNull('home_featured_order')
                    ->orWhere(fn (Builder $extra) => $extra->where('package_photo_removed', false)
                        ->where(fn (Builder $photos) => $photos->whereNotNull('package_photo_path')->orWhereNotNull('demo_photos'))
                        ->whereHas('inventoryItems', fn (Builder $items) => $items->publicStock(today('Asia/Amman')->toDateString())));
            })->orderByRaw('home_featured_order IS NULL');
        } else {
            $query->whereNotNull('home_featured_order');
        }

        return $query->orderBy('home_featured_order')->orderBy('id')->limit($shelf ? 12 : 3)
            ->get(['id', 'home_featured_order', 'name_ar', 'name_en', 'generic_name_ar', 'generic_name_en', 'strength_text', 'pack_size', 'pack_unit',
                'catalog_status', 'package_photo_path', 'package_photo_removed', 'demo_photos'])
            ->filter(fn (Medicine $item) => $item->home_featured_order !== null || $item->publicPackagePhotoUrl() !== null)
            ->values()->map(fn (Medicine $item) => $item->only([
                'id', 'name_ar', 'name_en', 'generic_name_ar', 'generic_name_en', 'strength_text', 'pack_size', 'pack_unit',
            ]) + [
                'photo_url' => $item->publicPackagePhotoUrl(),
            ])->all();
    }

    private function galleryPhoto(Governorate $item, ?Pharmacy $pharmacy): array
    {
        $credit = $item->photo_credit;
        $photoUrl = route('api.v1.customer.governorate-photo', ['code' => $item->code], absolute: false);
        $available = $item->has_photo && (empty($credit['demo_only']) || app()->isLocal());
        foreach (['cover', 'profile'] as $kind) {
            $path = $pharmacy?->photoPath($kind) ?? '';
            if (str_starts_with($path, 'directory-pharmacy-photos/storefronts/')) {
                return ['photo_url' => $pharmacy->photoUrl($kind), 'photo_credit' => Storage::disk('local')->json($path.'.json')];
            }
            if (Str::startsWith($path, ['pharmacy-photos/', 'pharmacy-review-photos/']) && Storage::disk('local')->exists($path)) {
                return ['photo_url' => $pharmacy->photoUrl($kind), 'photo_credit' => null];
            }
        }
        if ($available && $item->photo_pharmacy_id !== null && $item->photo_pharmacy_id === $pharmacy?->id) {
            return ['photo_url' => $photoUrl, 'photo_credit' => $credit];
        }
        if ($available && ! empty($credit['generated'])) {
            return ['photo_url' => $photoUrl, 'photo_credit' => $credit];
        }
        return ['photo_url' => $photoUrl.'?illustration=1', 'photo_credit' => ['generated' => true]];
    }
}

