<?php

namespace App\Queries\Customer;

use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class FavoriteCatalog
{
    public function items(User $user): array
    {
        $rows = DB::table('favorites')->where('user_id', $user->id)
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
            $records = $this->visible($type)->whereKey($ids->all())->get($columns)->keyBy('id');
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

        return $items;
    }

    public function visible(string $type)
    {
        return $type === 'medicine' ? Medicine::publicCatalog() : Pharmacy::where('status', 'active');
    }
}
