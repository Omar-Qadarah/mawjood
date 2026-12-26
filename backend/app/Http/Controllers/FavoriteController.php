<?php

namespace App\Http\Controllers;

use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

final class FavoriteController
{
    public function index(Request $request)
    {
        $rows = DB::table('favorites')->where('user_id', $request->user()->id)
            ->orderBy('id')->get(['medicine_id', 'pharmacy_id']);
        $items = [];
        foreach (['medicine', 'pharmacy'] as $type) {
            $ids = $rows->pluck($type.'_id')->filter();
            if ($ids->isEmpty()) {
                continue;
            }
            $columns = ['id', 'name_en', 'name_ar'];
            if ($type === 'medicine') {
                array_push($columns, 'strength_text', 'catalog_status', 'package_photo_path', 'package_photo_removed', 'demo_photos');
            } else {
                array_push($columns, 'city', 'cover_photo_path', 'profile_photo_path');
            }
            $records = $this->catalog($type)->whereKey($ids->all())->get($columns)->keyBy('id');
            foreach ($ids as $id) {
                if ($record = $records->get($id)) {
                    $items[] = [
                        'type' => $type, 'id' => $id,
                        'name' => $record->name_en ?: $record->name_ar,
                        'names' => ['en' => $record->name_en, 'ar' => $record->name_ar],
                        'photo' => $type === 'medicine' ? $record->publicPackagePhotoUrl()
                            : ($record->photoUrl('cover') ?? $record->photoUrl('profile')),
                        'city' => $record->city ?? null,
                        'detail' => $record->strength_text ?? '',
                    ];
                }
            }
        }

        return response()->json($items)->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request)
    {
        $data = $request->validate([
            'items' => 'required|array|min:1|max:100',
            'items.*.type' => 'required|in:medicine,pharmacy',
            'items.*.id' => 'required|integer|min:1',
            'remove' => 'sometimes|boolean',
            'import' => 'sometimes|boolean',
        ]);
        $groups = collect($data['items'])->groupBy('type');
        DB::transaction(function () use ($request, $groups): void {
            // Serialize saves with account closure so an in-flight favorite cannot outlive its account.
            $user = User::query()->lockForUpdate()->findOrFail($request->user()->id, ['id', 'is_active', 'anonymized_at']);
            abort_unless($user->is_active && $user->anonymized_at === null, 403);
            $this->applyChanges($request, $groups);
        });

        return response()->noContent();
    }

    private function applyChanges(Request $request, iterable $groups): void
    {
        $user = $request->user()->id;
        foreach ($groups as $type => $items) {
            $column = $type.'_id';
            $ids = $items->pluck('id')->unique()->values()->all();
            if ($request->boolean('remove')) {
                DB::table('favorites')->where('user_id', $user)->whereIn($column, $ids)->delete();
                continue;
            }
            $valid = $this->catalog($type)->whereKey($ids)->pluck('id');
            abort_if(!$request->boolean('import') && count($ids) !== $valid->count(), 422);
            if ($valid->isNotEmpty()) {
                DB::table('favorites')->upsert($valid->map(fn ($id) => [
                    'user_id' => $user, $column => $id,
                ])->all(), ['user_id', $column], [$column]);
            }
        }
    }

    private function catalog(string $type)
    {
        return $type === 'medicine' ? Medicine::publicCatalog() : Pharmacy::where('status', 'active');
    }
}
