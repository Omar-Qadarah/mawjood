<?php

namespace App\Actions\Customer;

use App\Models\User;
use App\Queries\Customer\FavoriteCatalog;
use Illuminate\Support\Facades\DB;

final class UpdateFavorites
{
    public function __construct(private readonly FavoriteCatalog $catalog) {}

    public function execute(User $account, array $data, bool $remove, bool $import): void
    {
        $groups = collect($data['items'])->groupBy('type');
        DB::transaction(function () use ($account, $groups, $remove, $import): void {
            // Serialize saves with account closure so an in-flight favorite cannot outlive its account.
            $user = User::query()->lockForUpdate()->findOrFail($account->id, ['id', 'is_active', 'anonymized_at']);
            abort_unless($user->is_active && $user->anonymized_at === null, 403);
            $this->applyChanges($account->id, $groups, $remove, $import);
        });
    }

    private function applyChanges(int $user, iterable $groups, bool $remove, bool $import): void
    {
        foreach ($groups as $type => $items) {
            $column = $type.'_id';
            $ids = $items->pluck('id')->unique()->values()->all();
            if ($remove) {
                DB::table('favorites')->where('user_id', $user)->whereIn($column, $ids)->delete();
                continue;
            }
            $valid = $this->catalog->visible($type)->whereKey($ids)->pluck('id');
            abort_if(!$import && count($ids) !== $valid->count(), 422);
            if ($valid->isNotEmpty()) {
                DB::table('favorites')->upsert($valid->map(fn ($id) => [
                    'user_id' => $user, $column => $id,
                ])->all(), ['user_id', $column], [$column]);
            }
        }
    }
}
