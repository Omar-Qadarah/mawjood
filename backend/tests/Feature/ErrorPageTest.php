<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class ErrorPageTest extends TestCase
{
    public function test_browser_errors_keep_their_status_without_exposing_debug_details(): void
    {
        config(['app.debug' => true]);
        Route::get('/test-restricted', fn () => abort(403, 'private-message'));
        Route::get('/test-error', fn () => throw new \RuntimeException('private-message'));

        foreach ([403 => 'test-restricted', 404 => 'test-missing', 500 => 'test-error'] as $status => $path) {
            foreach (['ar', 'en'] as $lang) {
                $this->get('/'.$path.'?lang='.$lang)
                    ->assertStatus($status)
                    ->assertSee('data-code="'.$status.'"', false)
                    ->assertSee(config("error_pages.$lang.$status.0"))
                    ->assertSee('dir="'.($lang === 'ar' ? 'rtl' : 'ltr').'"', false)
                    ->assertDontSee('private-message')
                    ->assertDontSee('vite/client');
            }
        }
    }

    public function test_json_requests_keep_their_error_format(): void
    {
        $this->get('/api/v1/test-missing')->assertNotFound()->assertJsonStructure(['message']);
        $this->getJson('/test-missing')->assertNotFound()->assertJsonStructure(['message']);
    }
}
