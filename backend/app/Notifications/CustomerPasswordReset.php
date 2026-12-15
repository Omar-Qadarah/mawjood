<?php

namespace App\Notifications;

class CustomerPasswordReset extends MawjoodPasswordReset
{
    protected function resetUrl($notifiable): string
    {
        $path = route('customer.password.reset', [
            'flow' => 'customer',
            'lang' => $notifiable->locale === 'ar' ? 'ar' : 'en',
        ], absolute: false);
        $fragment = http_build_query([
            'token' => $this->token,
            'email' => $notifiable->getEmailForPasswordReset(),
        ], encoding_type: PHP_QUERY_RFC3986);

        return rtrim(config('app.url'), '/').$path.'#'.$fragment;
    }
}
