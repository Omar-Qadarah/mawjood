<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PruneFileSessionsTest extends TestCase
{
    public function test_expiration_is_immediate_and_hourly_cleanup_preserves_active_sessions_and_revocations(): void
    {
        $disk = Storage::fake('session-pruning');
        config(['session.driver' => 'file', 'session.files' => $disk->path(''), 'session.lifetime' => 5]);
        $handler = session()->driver('file')->getHandler();
        $handler->write('expired', 'old');
        $handler->write('active', 'valid');
        $handler->write('revoked-testing-1', 'marker');
        touch($disk->path('expired'), time() - 301);

        $this->assertSame('', $handler->read('expired'));
        $disk->assertExists('expired');
        $this->artisan('sessions:prune')->assertSuccessful();
        $disk->assertMissing('expired');
        $this->assertSame('valid', $handler->read('active'));
        $this->assertSame('marker', $handler->read('revoked-testing-1'));

        $event = collect(Schedule::events())->sole(fn ($event) => str_contains((string) $event->command, 'sessions:prune'));
        $this->assertSame('0 * * * *', $event->expression);
        $this->assertTrue($event->withoutOverlapping);
    }
}
