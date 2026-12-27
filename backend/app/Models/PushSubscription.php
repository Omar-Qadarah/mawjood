<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PushSubscription extends Model
{
    protected $fillable = ['endpoint_hash', 'user_id', 'session_hash', 'subscription', 'language'];

    protected $hidden = ['subscription', 'endpoint_hash', 'session_hash'];

    protected static function booted(): void
    {
        static::updating(static function (self $device) {
            // Queued notices from before this device changed accounts must not be replayed.
            if ($device->isDirty(['user_id', 'session_hash'])) {
                $device->created_at = now();
            }
        });
    }

    protected function casts(): array
    {
        return ['subscription' => 'encrypted:array'];
    }

    public static function allowedEndpoint(string $url): bool
    {
        return preg_match('~\Ahttps://(?:fcm\.googleapis\.com/(?:fcm/send|wp)|updates\.push\.services\.mozilla\.com/wpush/v[12]|(?:[a-z0-9-]+\.)?push\.apple\.com)/[a-zA-Z0-9_:=.-]+\z~', $url) === 1;
    }
}
