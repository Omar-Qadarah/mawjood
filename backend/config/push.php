<?php

return [
    'subject' => env('WEB_PUSH_SUBJECT', env('APP_URL')),
    'key_path' => env('WEB_PUSH_KEY_PATH', storage_path('mawjood-push.key')),
];
