<?php

namespace App\Actions\Pharmacy;

use App\Models\InventoryItem;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class OwnerChangeIndex
{
    public static function enabled(): bool
    {
        return Schema::hasTable('owner_table_changes');
    }

    public static function heads(iterable $sites, string $topic): array
    {
        $heads = [];
        foreach ($sites as $id) {
            $heads[(int) $id] = 0;
        }
        ksort($heads);
        $versions = DB::table('owner_table_changes')->whereIn('pharmacy_id', array_keys($heads))
            ->where('topic', $topic)->where('record_id', 0)->pluck('version', 'pharmacy_id');

        return array_replace($heads, $versions->all());
    }

    public function restrict(Builder $query, ?string $cursor): array
    {
        $topic = $query->getModel() instanceof InventoryItem ? 'inventory' : 'reservations';
        $sites = request()->attributes->get('owner_pharmacy_ids') ?? [request()->integer('pharmacy_id')];
        $heads = self::heads($sites, $topic);
        ksort($heads);
        $scope = [request()->user()->getKey(), $topic, array_keys($heads), request('payment')];
        $encode = fn ($versions) => Crypt::encryptString(json_encode([$scope, $versions], JSON_THROW_ON_ERROR));
        $baseline = fn () => ['cursor' => $encode($heads)];
        if (! $cursor || preg_match('/^[a-f0-9]{64}$/D', $cursor)) {
            return $baseline();
        }
        try {
            [$owner, $previous] = json_decode(Crypt::decryptString($cursor), true, 512, JSON_THROW_ON_ERROR);
        } catch (DecryptException) {
            abort(422, 'Invalid table cursor.');
        }
        if ($scope !== $owner) {
            return $baseline();
        }

        $changed = [];
        $remaining = 2500;
        foreach ($heads as $site => $end) {
            if ($end < $previous[$site]) {
                return $baseline();
            }
            if ($end === $previous[$site]) {
                continue;
            }
            $changes = DB::table('owner_table_changes')->where('pharmacy_id', $site)->where('topic', $topic)
                ->where('version', '>', $previous[$site])->where('version', '<=', $end)
                ->where('record_id', '>', 0)->orderBy('version')->limit($remaining)
                ->pluck('version', 'record_id')->all();
            $changed += $changes;
            $remaining -= count($changes);
            $previous[$site] = $remaining ? $end : end($changes);
            if (! $remaining) {
                break;
            }
        }

        $query->whereKey(array_keys($changed));

        return ['cursor' => $encode($previous), 'delta' => true, 'more' => $previous !== $heads, 'candidates' => array_keys($changed)];
    }
}
