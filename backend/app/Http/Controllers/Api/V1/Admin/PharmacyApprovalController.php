<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Actions\Pharmacy\ApprovePharmacyAction;
use App\Http\Controllers\Controller;
use App\Models\Pharmacy;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PharmacyApprovalController extends Controller
{
    public function __invoke(
        Request $request,
        Pharmacy $pharmacy,
        ApprovePharmacyAction $approve,
    ): Response {
        $approve->execute($pharmacy, $request->user());

        return response()->noContent();
    }
}
