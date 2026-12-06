<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Customer\AnonymizeCustomerAction;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;

class CloseCustomerAccountController extends Controller
{
    public function __invoke(Request $request, AnonymizeCustomerAction $anonymize): Response
    {
        $data = $request->validate(['current_password' => ['required', 'string', 'max:255']]);
        $user = $request->user();

        $anonymize->execute($user, $user, $data['current_password']);

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->noContent();
    }
}
