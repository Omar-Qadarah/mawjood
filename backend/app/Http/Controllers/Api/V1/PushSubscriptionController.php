<?php

namespace App\Http\Controllers\Api\V1;

use App\Models\PushSubscription;
use App\Support\PushKeys;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class PushSubscriptionController
{
    public function __invoke(Request $request): Response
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
        $hash = hash('sha256', $data['endpoint']);
        $session = hash('sha256', $request->session()->getId());
        $owned = PushSubscription::where('user_id', $user->id)->where('endpoint_hash', $hash);
        if ($request->isMethod('delete')) {
            $owned->where('session_hash', $session)->delete();
            return response()->noContent();
        }
        if ($request->isMethod('post')) {
            $device = $owned->where('session_hash', $session)->first(['id', 'language']);
            $language = $request->input('language');
            if ($device && in_array($language, ['ar', 'en'], true) && $device->language !== $language) {
                $owned->update(['language' => $language]);
            }

            return response()->json(['active' => $device !== null]);
        }

        abort_unless(PushKeys::read(), 503);
        $input = $request->validate([
            'language' => ['required', Rule::in(['ar', 'en'])],
            'keys' => ['required', 'array:auth,p256dh'],
            'keys.auth' => ['required', 'string', 'regex:/\A[A-Za-z0-9_-]{22}\z/'],
            'keys.p256dh' => ['required', 'string', 'regex:/\AB[A-Za-z0-9_-]{86}\z/'],
        ]);
        PushSubscription::updateOrCreate(['endpoint_hash' => $hash], [
            'user_id' => $user->id,
            'session_hash' => $session,
            'language' => $input['language'],
            'subscription' => ['endpoint' => $data['endpoint'], 'keys' => $input['keys']],
        ]);
        $request->session()->put('device_push', true);

        return response()->noContent();
    }
}
