<?php

return [
    // Dedicated loopback instance. Unset means direct reads, including serve:fast.
    'port' => (int) env('MAWJOOD_DIRECTORY_PORT', 16387),
    'password' => env('MAWJOOD_DIRECTORY_SECRET'),
];
