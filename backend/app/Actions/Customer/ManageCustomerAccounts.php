<?php

namespace App\Actions\Customer;

use App\Actions\Pharmacy\RequirePharmacyOwner;
use App\Enums\PlatformRole;
use App\Http\Requests\Api\V1\Admin\SaveCustomerRequest;
use App\Models\User;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

final class ManageCustomerAccounts
{
    public function __construct(private readonly RevokeCustomerAccess $revoke) {}

    public function create(SaveCustomerRequest $request): User
    {
        return DB::transaction(function () use ($request): User {
            $customer = new User($request->safe()->except('is_active'));
            $customer->is_active = $request->boolean('is_active', true);
            $customer->save();
            AuditActivity::record($request->user(), $customer, 'customer.created', null, AuditActivity::snapshot($customer));

            return $customer;
        }, attempts: 3);
    }

    public function update(SaveCustomerRequest $request, User $customer): User
    {
        return DB::transaction(function () use ($request, $customer): User {
            $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
            $this->ensureCustomer($customer);
            abort_if($customer->anonymized_at !== null, 409, 'An anonymized account cannot be edited.');

            $previous = AuditActivity::snapshot($customer);
            $emailChanged = $request->has('email') && $request->input('email') !== $customer->email;
            if ($emailChanged) {
                $customer->email_verified_at = null;
                $customer->google_id = null;
            }
            if ($emailChanged || $request->has('password') || ($request->has('is_active') && ! $request->boolean('is_active'))) {
                $this->revoke->execute($customer);
            }
            if ($request->has('is_active')) {
                if (! $request->boolean('is_active')) {
                    RequirePharmacyOwner::beforeDeactivating($customer);
                }
                $customer->is_active = $request->boolean('is_active');
            }

            $customer->fill($request->safe()->except('is_active'))->save();
            AuditActivity::record($request->user(), $customer, 'customer.updated', $previous, AuditActivity::snapshot($customer));

            return $customer;
        }, attempts: 3);
    }

    public function delete(Request $request, User $customer): void
    {
        try {
            DB::transaction(function () use ($customer, $request): void {
                $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
                $this->ensureCustomer($customer);
                abort_if($customer->anonymized_at !== null, 409, 'An anonymized account must be kept for its history.');
                abort_if($customer->memberships()->exists(), 409, 'This customer has pharmacy memberships. Anonymize the account to preserve them.');
                $this->revoke->execute($customer);
                $photos = array_values(array_unique(array_filter([$customer->avatar_path, $customer->avatar_original_path])));
                $customer->delete();
                AuditActivity::forgetCustomerIdentity($customer);
                AuditActivity::record($request->user(), $customer, 'customer.deleted', ['is_active' => $customer->is_active], null);
                if ($photos !== []) {
                    abort_unless(Storage::disk('local')->delete($photos), 503, 'Could not remove the customer’s profile photos. Try again.');
                }
            });
        } catch (QueryException $exception) {
            if (($exception->errorInfo[1] ?? null) !== 1451) {
                throw $exception;
            }

            abort(409, 'This customer has related records. Anonymize the account to preserve them.');
        }
    }

    public function ensureCustomer(User $customer): void
    {
        abort_unless($customer->platform_role === PlatformRole::Customer, 404);
    }
}
