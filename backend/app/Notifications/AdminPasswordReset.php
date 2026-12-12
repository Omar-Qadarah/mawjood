<?php

namespace App\Notifications;

class AdminPasswordReset extends MawjoodPasswordReset
{
    protected function resetUrl($notifiable)
    {
        $path = route('admin.password.reset', ['lang' => $notifiable->locale === 'ar' ? 'ar' : 'en'], absolute: false);
        $fragment = http_build_query([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ], encoding_type: PHP_QUERY_RFC3986);

        return rtrim(config('app.url'), '/').$path.'#'.$fragment;
    }
}
