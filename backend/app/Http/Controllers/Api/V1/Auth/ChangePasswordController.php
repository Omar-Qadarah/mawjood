<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Actions\Auth\ChangeAccountPassword;
use App\Http\Controllers\Controller;
use App\Models\PushSubscription;
use App\Rules\AccountPassword;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ChangePasswordController extends Controller
{
    public function __invoke(Request $request, ChangeAccountPassword $change): Response
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'max:255'],
            'password' => [...AccountPassword::changeRules(), 'different:current_password'],
        ]);

        $user = $change->execute($request->user(), $data);

        if ($request->hasSession()) {
            $request->user()->setRawAttributes($user->getAttributes(), true);
            $previous = hash('sha256', $request->session()->getId());
            $request->session()->regenerate(true);
            $devices = PushSubscription::where('user_id', $user->id);
            (clone $devices)->where('session_hash', '!=', $previous)->delete();
            $devices->where('session_hash', $previous)->update([
                'session_hash' => hash('sha256', $request->session()->getId()),
            ]);
        }

        return response()->noContent();
    }
}
