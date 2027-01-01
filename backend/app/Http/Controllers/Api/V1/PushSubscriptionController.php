<?php

namespace App\Http\Controllers\Api\V1;

use App\Actions\Notifications\DeviceSubscriptions;
use App\Models\PushSubscription;
use App\Support\PushKeys;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class PushSubscriptionController
{
    public function __invoke(Request $request, DeviceSubscriptions $devices): Response
    {
        $user = $request->user();
        abort_unless($user->is_active && $request->hasSession(), 403);
        $data = $request->validate([
            'endpoint' => ['required', 'string', 'max:2048', static function ($attribute, $value, $fail) {
                if (! is_string($value) || ! PushSubscription::allowedEndpoint($value)) {
                    $fail('Invalid push service.');
                }
            }],
        ]);
        $session = hash('sha256', $request->session()->getId());
        $endpoint = $data['endpoint'];
        if ($request->isMethod('delete')) {
            $devices->remove($user, $endpoint, $session);

            return response()->noContent();
        }
        if ($request->isMethod('post')) {
            $active = $devices->check($user, $endpoint, $session, $request->input('language'));

            return response()->json(['active' => $active]);
        }

        abort_unless(PushKeys::read(), 503);
        $input = $request->validate([
            'language' => ['required', Rule::in(['ar', 'en'])],
            'keys' => ['required', 'array:auth,p256dh'],
            'keys.auth' => ['required', 'string', 'regex:/\A[A-Za-z0-9_-]{22}\z/'],
            'keys.p256dh' => ['required', 'string', 'regex:/\AB[A-Za-z0-9_-]{86}\z/'],
        ]);
        $devices->subscribe($user, $endpoint, $session, $input);
        $request->session()->put('device_push', true);

        return response()->noContent();
    }
}
