<?php

namespace App\Actions\Customer;

use App\Actions\Pharmacy\RequirePharmacyOwner;
use App\Enums\PlatformRole;
use App\Enums\ReservationStatus;
use App\Models\AccountDraft;
use App\Models\AuditLog;
use App\Models\Reservation;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class AnonymizeCustomerAction
{
    public function execute(User $customer, User $actor, ?string $currentPassword = null): User
    {
        return DB::transaction(function () use ($customer, $actor, $currentPassword): User {
            $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
            abort_unless($customer->platform_role === PlatformRole::Customer, 404);

            if ($customer->anonymized_at !== null) {
                return $customer;
            }

            if ($actor->is($customer)) {
                abort_unless($customer->is_active, 403);
                if (! $customer->password || ! Hash::check($currentPassword ?? '', $customer->password)) {
                    throw ValidationException::withMessages(['current_password' => 'The current password is incorrect.']);
                }

                abort_if(DB::table('reservations')->where('user_id', $customer->id)
                    ->whereIn('status', [ReservationStatus::Pending->value, ReservationStatus::Confirmed->value])->exists(),
                    409, 'Finish or cancel your active reservations before deleting your account.');
            }

            $unsettled = Reservation::where('user_id', $customer->id)
                ->whereHas('sandboxPayment', fn ($payment) => $payment->where(function ($query) {
                    $query->where(fn ($checkout) => $checkout->whereNull('paid_at')->where('expires_at', '>', now()))
                        ->orWhereIn('expiry_refund_status', ['pending', 'requires_action'])
                        ->orWhere(fn ($paid) => $paid->whereNotNull('paid_at')
                            ->where(fn ($refund) => $refund->whereNull('expiry_refund_status')
                                ->orWhere('expiry_refund_status', '!=', 'succeeded'))
                            ->where('reservations.status', '!=', ReservationStatus::Completed->value));
                }))->exists();
            abort_if($unsettled, 409, 'A payment or refund is still outstanding.');

            RequirePharmacyOwner::beforeDeactivating($customer);
            app(RevokeCustomerAccess::class)->execute($customer);
            $photos = array_values(array_unique(array_filter([$customer->avatar_path, $customer->avatar_original_path])));
            $customer->forceFill([
                'name' => 'Anonymized customer',
                'email' => null,
                'email_verified_at' => null,
                'google_id' => null,
                'password' => null,
                'phone' => null,
                'phone_verified_at' => null,
                'avatar_path' => null,
                'avatar_original_path' => null,
                'avatar_crop_settings' => null,
                'locale' => 'ar',
                'is_active' => false,
                'anonymized_at' => now(),
            ])->save();

            $customer->savedAddress()->delete();
            DB::table('favorites')->where('user_id', $customer->id)->delete();
            AccountDraft::where('user_id', $customer->id)->delete();
            DB::table('reservations')->where('user_id', $customer->id)->whereNotNull('prescription_remainder')
                ->update(['prescription_remainder' => null]);

            AuditActivity::forgetCustomerIdentity($customer);
            AuditLog::forceCreate([
                'actor_id' => $actor->id,
                'action' => 'customer.anonymized',
                'subject_type' => $customer->getMorphClass(),
                'subject_id' => $customer->id,
                'old_values' => ['identity_state' => 'identified'],
                'new_values' => ['identity_state' => 'anonymized'],
                'created_at' => now(),
            ]);

            if ($photos !== []) {
                abort_unless(Storage::disk('local')->delete($photos), 503, 'Could not remove the customer’s profile photos. Try again.');
            }

            return $customer;
        }, attempts: 3);
    }
}
