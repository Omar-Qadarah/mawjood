<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Customer\RevokeCustomerAccess;
use App\Actions\Pharmacy\RequirePharmacyOwner;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\SaveCustomerRequest;
use App\Http\Resources\Api\V1\Admin\CustomerResource;
use App\Models\Reservation;
use App\Models\User;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use App\Support\AmmanDates;
use App\Support\AuditActivity;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class CustomerController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive,anonymized'],
            'view' => ['sometimes', 'in:bookers'],
            'governorate' => ['nullable', Rule::in(array_keys(config('jordan')))],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $customers = User::query()
            ->withCount('memberships')
            ->when(isset($filters['name']), function ($query) use ($filters): void {
                $pattern = '%'.strtr($filters['name'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]);
            })
            ->when(isset($filters['search']), function ($query) use ($filters): void {
                $pattern = '%'.strtr($filters['search'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->where(fn ($names) => $names->whereRaw("name LIKE ? ESCAPE '!'", [$pattern])
                    ->orWhereRaw("email LIKE ? ESCAPE '!'", [$pattern]));
            });

        if (($filters['status'] ?? null) === 'anonymized') {
            $customers->whereNotNull('anonymized_at');
        } elseif (isset($filters['status'])) {
            $customers->whereNull('anonymized_at')->where('is_active', $filters['status'] === 'active');
        }

        if (($filters['view'] ?? null) === 'bookers') {
            $bookings = Reservation::query()->select('user_id')
                ->when(isset($filters['governorate']), fn ($query) => $query
                    ->whereHas('pharmacy', fn ($pharmacy) => $pharmacy->where('governorate', $filters['governorate'])));
            $customers->whereIn('users.id', AmmanDates::filter($bookings, 'reservations.created_at', $filters));
        } else {
            $customers->where('platform_role', PlatformRole::Customer->value);
        }

        $customers = AdminTableSort::apply($request, $customers, [
            'name' => 'name',
            'email' => 'email',
            'joined' => 'created_at',
            'status' => DB::raw('CASE WHEN anonymized_at IS NOT NULL THEN 0 WHEN is_active = 0 THEN 1 ELSE 2 END'),
            'members' => 'memberships_count',
        ])->latest('id')->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString();

        return CustomerResource::collection($customers);
    }

    public function store(SaveCustomerRequest $request): JsonResponse
    {
        $customer = DB::transaction(function () use ($request): User {
            $customer = new User($request->safe()->except('is_active'));
            $customer->is_active = $request->boolean('is_active', true);
            $customer->save();
            AuditActivity::record($request->user(), $customer, 'customer.created', null, AuditActivity::snapshot($customer));

            return $customer;
        }, attempts: 3);

        return CustomerResource::make($customer->refresh()->loadCount('memberships'))
            ->response()->setStatusCode(201);
    }

    public function show(Request $request, User $customer): CustomerResource
    {
        $this->ensureCustomer($customer);
        $filters = $request->validate(['reservation_page' => ['sometimes', 'integer', 'min:1']]);

        $bookings = Reservation::query()->where('user_id', $customer->id)
            ->with('pharmacy:id,name_ar,name_en')->latest('created_at')->latest('id')
            ->paginate(10, ['id', 'pharmacy_id', 'status', 'created_at'], 'reservation_page', $filters['reservation_page'] ?? 1)
            ->through(fn (Reservation $booking) => [
                'id' => $booking->id,
                'status' => $booking->status->value,
                'created_at' => $booking->created_at,
                'pharmacy' => $booking->pharmacy?->only(['id', 'name_ar', 'name_en']),
            ]);

        return CustomerResource::make($customer->load('memberships.pharmacy'))->additional(['reservations' => [
            'data' => $bookings->items(),
            'current_page' => $bookings->currentPage(),
            'last_page' => $bookings->lastPage(),
            'total' => $bookings->total(),
        ]]);
    }

    public function update(SaveCustomerRequest $request, User $customer): CustomerResource
    {
        $customer = DB::transaction(function () use ($request, $customer): User {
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
                app(RevokeCustomerAccess::class)->execute($customer);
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

        return CustomerResource::make($customer->refresh()->loadCount('memberships'));
    }

    public function destroy(Request $request, User $customer): Response
    {
        try {
            DB::transaction(function () use ($customer, $request): void {
                $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
                $this->ensureCustomer($customer);
                abort_if($customer->anonymized_at !== null, 409, 'An anonymized account must be kept for its history.');
                abort_if($customer->memberships()->exists(), 409, 'This customer has pharmacy memberships. Anonymize the account to preserve them.');
                app(RevokeCustomerAccess::class)->execute($customer);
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

        return response()->noContent();
    }

    private function ensureCustomer(User $customer): void
    {
        abort_unless($customer->platform_role === PlatformRole::Customer, 404);
    }
}
