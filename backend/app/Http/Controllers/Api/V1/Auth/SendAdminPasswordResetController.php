<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\AccountPasswordRecovery;
use App\Enums\PlatformRole;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class SendAdminPasswordResetController extends Controller
{
    public function __invoke(Request $request, AccountPasswordRecovery $recovery): Response
    {
        $data = $request->validate(['email' => ['required', 'string', 'email', 'max:190']]);
        $recovery->sendLink($data['email'], PlatformRole::Admin);

        return response()->noContent();
    }
}
