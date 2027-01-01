<?php

namespace App\Actions\Account;

use App\Models\AccountDraft;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class SaveAccountDraft
{
    public function execute(User $user, array $data, ?int $pharmacy): array
    {
        $slot = $data['slot'];
        $content = $data['content'];

        return DB::transaction(function () use ($user, $data, $slot, $content, $pharmacy) {
            // Serialize creation as well as updates for this account, never across accounts.
            User::whereKey($user->id)->lockForUpdate()->firstOrFail(['id']);
            $query = AccountDraft::where('user_id', $user->id);
            $row = (clone $query)->where('slot', $slot)->first();
            if ($row && $row->version === $data['version']) {
                return ['version' => $row->version];
            }
            if ($row?->version !== $data['base'] && ($row || $content !== null)) {
                return ['code' => 'draft_changed', 'version' => $row?->version];
            }
            if ($content === null) {
                $row?->delete();
                return ['version' => null];
            }
            if (! $row) {
                abort_if($query->count() >= 100, 422, 'Too many drafts.');
                $row = new AccountDraft();
                $row->user_id = $user->id;
                $row->slot = $slot;
            }
            $row->pharmacy_id = $pharmacy;
            $row->content = $content;
            $row->version = $data['version'];
            $row->save();

            return ['version' => $row->version];
        });
    }
}
