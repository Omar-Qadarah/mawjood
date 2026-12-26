<?php

return [
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
    ],

    'public_images' => env('CLOUDINARY_PUBLIC_IMAGES_ENABLED', false) ? [
        'cloud' => env('CLOUDINARY_CLOUD_NAME'),
        'images' => json_decode((string) env('CLOUDINARY_PUBLIC_IMAGES', '{}'), true),
    ] : null,

    'google_maps' => ['browser_key' => env('GOOGLE_MAPS_BROWSER_KEY')],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'stripe_reservations' => [
        'cli_path' => env('STRIPE_CLI_PATH'),
        'enabled' => env('STRIPE_RESERVATION_SANDBOX', false),
        'secret' => env('STRIPE_RESERVATION_TEST_SECRET'),
        'webhook_secret' => env('STRIPE_RESERVATION_TEST_WEBHOOK_SECRET'),
    ],

    'gemini' => [
        'key' => env('GEMINI_API_KEY'),
        'prescription_model' => 'gemini-3.1-flash-lite',
    ],

    'photon' => [
        'url' => env('PHOTON_SEARCH_URL', 'https://photon.komoot.io/api/'),
        'reverse_url' => env('PHOTON_REVERSE_URL', rtrim(dirname(rtrim(env('PHOTON_SEARCH_URL', 'https://photon.komoot.io/api/'), '/')), '/').'/reverse'),
    ],

    'ollama' => [
        'prescription_model' => env('OLLAMA_PRESCRIPTION_MODEL', 'qwen3-vl:2b-instruct'),
        'smart_search_model' => env('OLLAMA_SMART_SEARCH_MODEL', 'mawjood-search:4b-lora'),
        'smart_search_fallback_model' => env('OLLAMA_SMART_SEARCH_FALLBACK_MODEL', 'qwen3-vl:4b-instruct'),
        'prescription_name_model' => env('OLLAMA_PRESCRIPTION_NAME_MODEL', 'qwen3-vl:4b-instruct'),
    ],

    'openai' => [
        'key' => env('OPENAI_API_KEY'),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
