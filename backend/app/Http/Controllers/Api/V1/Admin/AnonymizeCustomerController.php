<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Customer\AnonymizeCustomerAction;
use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\CustomerResource;
use App\Models\User;
use Illuminate\Http\Request;

class AnonymizeCustomerController extends Controller
{
    public function __invoke(Request $request, User $customer, AnonymizeCustomerAction $action): CustomerResource
    {
        return CustomerResource::make($action->execute($customer, $request->user())->loadCount('memberships'));
    }
}
