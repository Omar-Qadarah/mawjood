<?php

namespace App\Actions\Customer;

use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class RevokeCustomerAccess
{
    /** Run inside the account transaction, before clearing the email. */
    public function execute(User $customer): void
    {
        $customer->setRememberToken(null);
        if ($customer->email !== null) {
            DB::table(config('auth.passwords.users.table'))->where('email', $customer->email)->delete();
        }

        PushSubscription::where('user_id', $customer->id)->delete();
        DB::table('personal_access_tokens')->where('tokenable_type', $customer->getMorphClass())
            ->where('tokenable_id', $customer->id)->delete();

        if (config('session.driver') === 'database') {
            DB::connection(config('session.connection'))->table(config('session.table'))
                ->where('user_id', $customer->id)->delete();
        }
    }
}
