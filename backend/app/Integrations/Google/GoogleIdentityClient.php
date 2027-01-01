<?php

namespace App\Integrations\Google;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

final class GoogleIdentityClient
{
    public function verifiedProfile(string $code, string $verifier): ?array
    {
        try {
            $token = Http::withoutRedirecting()->timeout(12)->asForm()->post('https://oauth2.googleapis.com/token', [
                'client_id' => config('services.google.client_id'),
                'client_secret' => config('services.google.client_secret'),
                'redirect_uri' => route('google.callback'),
                'grant_type' => 'authorization_code',
                'code_verifier' => $verifier,
                'code' => $code,
            ]);
            if (! $token->successful() || ! is_string($token['access_token']) || blank($token['access_token'])) {
                return null;
            }
            $profile = Http::withoutRedirecting()->timeout(10)->withToken($token['access_token'])
                ->get('https://openidconnect.googleapis.com/v1/userinfo');
        } catch (ConnectionException) {
            return null;
        }

        if (! $profile->successful() || $profile['email_verified'] !== true
            || ! is_string($profile['sub']) || ! preg_match('/^[0-9]{1,64}$/D', $profile['sub'])
            || ! is_string($profile['email']) || strlen($profile['email']) > 190
            || ! filter_var($profile['email'], FILTER_VALIDATE_EMAIL)) {
            return null;
        }

        return $profile->json();
    }
}
