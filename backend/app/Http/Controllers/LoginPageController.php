<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class LoginPageController extends Controller
{
    public function __invoke(Request $request): View|RedirectResponse
    {
        $user = $request->user();
        if ($user && PortalAccess::role($user) !== null) {
            return redirect(PortalAccess::destination($user, $request->session()->pull('url.intended')));
        }

        return view('admin.pharmacies');
    }
}
