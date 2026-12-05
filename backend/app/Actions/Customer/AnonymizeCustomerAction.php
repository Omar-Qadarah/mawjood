<?php

namespace App\Actions\Customer;

use App\Enums\PlatformRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AnonymizeCustomerAction
{
    public function execute(User $customer, User $admin): User
    {
        return DB::transaction(function () use ($customer, $admin): User {
            $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
            abort_unless($customer->platform_role === PlatformRole::Customer, 404);

            if ($customer->anonymized_at !== null) {
                return $customer;
            }

            $email = $customer->email;
            $photos = array_values(array_unique(array_filter([$customer->avatar_path, $customer->avatar_original_path])));
            $customer->forceFill([
                'name' => 'Anonymized customer',
                'email' => null,
                'email_verified_at' => null,
                'google_id' => null,
                'password' => null,
                'phone' => null,
                'phone_verified_at' => null,
                'remember_token' => null,
                'avatar_path' => null,
                'avatar_original_path' => null,
                'avatar_crop_settings' => null,
                'locale' => 'ar',
                'is_active' => false,
                'anonymized_at' => now(),
            ])->save();

            $customer->savedAddress()->delete();
            DB::table('reservations')->where('user_id', $customer->id)->whereNotNull('prescription_remainder')
                ->update(['prescription_remainder' => null]);

            if ($email !== null) {
                DB::table(config('auth.passwords.users.table'))->where('email', $email)->delete();
            }

            DB::table('personal_access_tokens')->where('tokenable_type', $customer->getMorphClass())
                ->where('tokenable_id', $customer->id)->delete();

            if (config('session.driver') === 'database') {
                DB::connection(config('session.connection'))->table(config('session.table'))->where('user_id', $customer->id)->delete();
            }

            AuditLog::forceCreate([
                'actor_id' => $admin->id,
                'action' => 'customer.anonymized',
                'subject_type' => $customer->getMorphClass(),
                'subject_id' => $customer->id,
                'created_at' => now(),
            ]);

            if ($photos !== []) {
                abort_unless(Storage::disk('local')->delete($photos), 503, 'Could not remove the customer’s profile photos. Try again.');
            }

            return $customer;
        });
    }
}
