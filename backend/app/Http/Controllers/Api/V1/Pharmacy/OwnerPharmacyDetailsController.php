<?php

namespace App\Http\Controllers\Api\V1\Pharmacy;

use App\Actions\Pharmacy\SavePharmacyAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Pharmacy\UpdateOwnedPharmacyRequest;
use App\Http\Resources\Api\V1\Pharmacy\PharmacyResource;
use App\Models\Pharmacy;

class OwnerPharmacyDetailsController extends Controller
{
    public function show(Pharmacy $pharmacy): PharmacyResource
    {
        return PharmacyResource::make($pharmacy);
    }

    public function update(
        UpdateOwnedPharmacyRequest $request,
        Pharmacy $pharmacy,
        SavePharmacyAction $action
    ): PharmacyResource {
        return PharmacyResource::make($action->execute($pharmacy, $request->validated(), $request->user()));
    }
}
