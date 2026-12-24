<?php

namespace App\Http\Controllers;

use App\Enums\PlatformRole;
use App\Models\User;
use App\Support\PortalAccess;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

final class GoogleLoginController extends Controller
{
    public function start(Request $request): RedirectResponse
    {
        if ($request->user()) {
            return redirect('/login');
        }
        abort_unless(config('services.google.client_id') && config('services.google.client_secret'), 404);
        $request->session()->forget('google_link');
        $state = Str::random(48);
        $verifier = Str::random(64);
        $request->session()->put('google_login', [
            'android' => str_contains((string) $request->userAgent(), 'Android'),
            'state' => $state, 'verifier' => $verifier, 'expires' => time() + 600,
            'language' => $request->query('lang') === 'en' ? 'en' : 'ar',
            'owner' => $request->query('from') === 'owner',
        ]);

        return redirect()->away('https://accounts.google.com/o/oauth2/v2/auth?'.http_build_query([
            'client_id' => config('services.google.client_id'),
            'redirect_uri' => route('google.callback'),
            'response_type' => 'code',
            'scope' => 'openid email profile',
            'state' => $state,
            'code_challenge_method' => 'S256',
            'code_challenge' => rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '='),
            'prompt' => 'select_account',
        ]))->header('Cache-Control', 'no-store');
    }

    public function callback(Request $request): RedirectResponse|\Illuminate\Http\Response
    {
        $flow = $request->session()->pull('google_login');
        $lang = $flow['language'] ?? 'ar';
        $fail = fn (string $reason = 'failed') => redirect()->route('login', [
            'lang' => $lang, 'google' => $reason, 'from' => ($flow['owner'] ?? false) ? 'owner' : null,
        ])->header('Referrer-Policy', 'no-referrer');

        if ($request->user() || ! $flow || $flow['expires'] < time()
            || ! is_string($request->query('state')) || ! hash_equals($flow['state'], $request->query('state'))) {
            return $fail();
        }
        if ($request->query('error') === 'access_denied') {
            return $fail('cancelled');
        }
        $code = $request->query('code');
        if (! is_string($code) || $code === '' || strlen($code) > 4096) {
            return $fail();
        }

        try {
            $token = Http::withoutRedirecting()->timeout(12)->asForm()->post('https://oauth2.googleapis.com/token', [
                'client_id' => config('services.google.client_id'),
                'client_secret' => config('services.google.client_secret'),
                'redirect_uri' => route('google.callback'),
                'grant_type' => 'authorization_code',
                'code_verifier' => $flow['verifier'],
                'code' => $code,
            ]);
            if (! $token->successful() || ! is_string($token['access_token']) || blank($token['access_token'])) {
                return $fail();
            }
            $profile = Http::withoutRedirecting()->timeout(10)->withToken($token['access_token'])
                ->get('https://openidconnect.googleapis.com/v1/userinfo');
        } catch (ConnectionException) {
            return $fail();
        }

        if (! $profile->successful() || $profile['email_verified'] !== true
            || ! is_string($profile['sub']) || ! preg_match('/^[0-9]{1,64}$/D', $profile['sub'])
            || ! is_string($profile['email']) || strlen($profile['email']) > 190
            || ! filter_var($profile['email'], FILTER_VALIDATE_EMAIL)) {
            return $fail();
        }

        $email = Str::lower($profile['email']);
        $user = User::where('google_id', $profile['sub'])->first();
        if (! $user) {
            if ($existing = User::where('email', $email)->first()) {
                if ($existing->platform_role === PlatformRole::Customer && $existing->is_active
                    && ! $existing->anonymized_at && ! $existing->google_id && $existing->password) {
                    $request->session()->put('google_link', [
                        'id' => $existing->id, 'email' => $email, 'sub' => $profile['sub'],
                        'expires' => time() + 600, 'token' => Str::random(40),
                    ]);

                    return $fail('link');
                }
                return $fail('existing');
            }
            $name = is_string($profile['name']) ? trim($profile['name']) : '';
            try {
                $user = User::forceCreate([
                    'name' => Str::substr($name ?: Str::before($email, '@'), 0, 150),
                    'email' => $email, 'email_verified_at' => now(), 'google_id' => $profile['sub'],
                    'locale' => $lang, 'platform_role' => PlatformRole::Customer,
                ])->refresh();
            } catch (UniqueConstraintViolationException) {
                return $fail('existing');
            }
        }
        if ($user->platform_role !== PlatformRole::Customer || ! $user->is_active || $user->anonymized_at
            || Str::lower((string) $user->email) !== $email) {
            return $fail();
        }
        Auth::guard('web')->login($user);
        $request->session()->regenerate();
        $intended = $request->session()->pull('url.intended');
        $target = PortalAccess::destination($user, $flow['owner'] ? '/signup?from=owner&lang='.$lang : $intended);

        $destination = url()->query($target, ['lang' => $lang]);
        if ($flow['android'] ?? false) {
            return response()->view('auth-return', ['destination' => $destination])
                ->header('Referrer-Policy', 'no-referrer')->header('Cache-Control', 'private, no-store');
        }

        return redirect($destination)->header('Referrer-Policy', 'no-referrer');
    }
}
