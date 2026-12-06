<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;

class LogoutController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $this->endSession($request);

        return response()->noContent();
    }

    public function redirectHome(Request $request): RedirectResponse
    {
        $this->endSession($request);

        return redirect()->route('customer.home', ['lang' => $request->query('lang') === 'en' ? 'en' : 'ar'], 303);
    }

    private function endSession(Request $request): void
    {
        Auth::guard('web')->logout();

        $request->session()->invalidate();
        $request->session()->regenerateToken();
    }
}