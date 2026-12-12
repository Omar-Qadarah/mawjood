<?php

namespace App\Notifications;

use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Notifications\Messages\MailMessage;

abstract class MawjoodPasswordReset extends ResetPassword
{
    public function toMail($notifiable): MailMessage
    {
        if ($notifiable->locale !== 'ar') {
            return parent::toMail($notifiable);
        }

        $expiry = config('auth.passwords.'.config('auth.defaults.passwords').'.expire');

        return (new MailMessage)
            ->subject('استعادة كلمة المرور في موجود')
            ->greeting('مرحبًا،')
            ->line('تلقّينا طلبًا لتغيير كلمة المرور لحسابك في موجود.')
            ->action('تعيين كلمة مرور جديدة', $this->resetUrl($notifiable))
            ->line("تنتهي صلاحية هذا الرابط بعد {$expiry} دقائق.")
            ->line('إذا لم تطلب تغيير كلمة المرور، يمكنك تجاهل هذه الرسالة.');
    }
}
