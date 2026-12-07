<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\RequirePharmacyOwner;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Admin\SaveCustomerRequest;
use App\Http\Resources\Api\V1\Admin\CustomerResource;
use App\Models\User;
use App\Support\AdminPageSize;
use App\Support\AdminTableSort;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

class CustomerController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:100'],
            'name' => ['sometimes', 'string', 'max:100'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);

        $customers = User::query()
            ->where('platform_role', PlatformRole::Customer->value)
            ->withCount('memberships')
            ->when(isset($filters['name']), function ($query) use ($filters): void {
                $pattern = '%'.strtr($filters['name'], ['!' => '!!', '%' => '!%', '_' => '!_']).'%';
                $query->whereRaw("name LIKE ? ESCAPE '!'", [$pattern]);
            })
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%");
                });
            })
            ->when(isset($filters['status']), fn ($query) => $query->where('is_active', $filters['status'] === 'active'));

        $customers = AdminTableSort::apply($request, $customers, [
            'name' => 'name', 'email' => 'email', 'status' => 'is_active', 'members' => 'memberships_count',
        ])->latest('id')->paginate(AdminPageSize::fromRequest($request, 20))->withQueryString();

        return CustomerResource::collection($customers);
    }

    public function store(SaveCustomerRequest $request): JsonResponse
    {
        $customer = new User($request->safe()->except('is_active'));
        $customer->is_active = $request->boolean('is_active', true);
        $customer->save();

        return CustomerResource::make($customer->refresh()->loadCount('memberships'))
            ->response()->setStatusCode(201);
    }

    public function show(User $customer): CustomerResource
    {
        $this->ensureCustomer($customer);

        return CustomerResource::make($customer->load('memberships.pharmacy'));
    }

    public function update(SaveCustomerRequest $request, User $customer): CustomerResource
    {
        $customer = DB::transaction(function () use ($request, $customer): User {
            $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
            $this->ensureCustomer($customer);
            abort_if($customer->anonymized_at !== null, 409, 'An anonymized account cannot be edited.');

            if ($request->has('is_active')) {
                if (! $request->boolean('is_active')) {
                    RequirePharmacyOwner::beforeDeactivating($customer);
                }
                $customer->is_active = $request->boolean('is_active');
            }

            $customer->fill($request->safe()->except('is_active'))->save();

            return $customer;
        }, attempts: 3);

        return CustomerResource::make($customer->refresh()->loadCount('memberships'));
    }

    public function destroy(User $customer): Response
    {
        try {
            DB::transaction(function () use ($customer): void {
                $customer = User::query()->lockForUpdate()->findOrFail($customer->id);
                $this->ensureCustomer($customer);
                abort_if($customer->anonymized_at !== null, 409, 'An anonymized account must be kept for its history.');
                abort_if($customer->memberships()->exists(), 409, 'This customer has pharmacy memberships. Anonymize the account to preserve them.');
                $customer->delete();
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
