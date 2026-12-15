<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use Illuminate\Http\Response;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class LoginPageController extends Controller
{
    public function __invoke(Request $request, BrowserPageController $page): Response|RedirectResponse
    {
        $user = $request->user();
        if ($request->routeIs('login') && $request->query('from') === 'owner') {
            $request->session()->put('url.intended', route('customer.signup', [
                'from' => 'owner', 'lang' => $request->query('lang') === 'ar' ? 'ar' : 'en',
            ], absolute: false));
        }
        if ($user && PortalAccess::role($user) !== null) {
            return redirect(PortalAccess::destination($user, $request->session()->pull('url.intended')));
        }

        return $page($request);
    }
}
