<?php

namespace Tests\Feature;

use Illuminate\Session\EncryptedStore;
use Tests\TestCase;

class TransportSecurityTest extends TestCase
{
    public function test_production_rejects_plain_http_before_starting_a_session(): void
    {
        $this->app['env'] = 'production';

        $this->postJson('http://example.test/api/v1/auth/login')
            ->assertForbidden()
            ->assertCookieMissing(config('session.cookie'));

        $this->get('https://example.test/up')->assertOk();
    }

    public function test_local_http_still_works_with_encrypted_sessions(): void
    {
        $this->get('http://127.0.0.1/up')->assertOk();
        $this->assertInstanceOf(EncryptedStore::class, app('session.store'));
        $this->assertTrue(config('session.http_only'));
        $this->assertSame('lax', config('session.same_site'));
    }
}
