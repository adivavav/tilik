<?php

return [
    'demo_password' => env('HELPDESK_DEMO_PASSWORD'),
    'timezone' => env('HELPDESK_TIMEZONE', 'Asia/Jakarta'),
    'business_days' => array_map('intval', explode(',', env('HELPDESK_BUSINESS_DAYS', '1,2,3,4,5'))),
    'day_start' => env('HELPDESK_DAY_START', '09:00'),
    'day_end' => env('HELPDESK_DAY_END', '17:00'),
];
