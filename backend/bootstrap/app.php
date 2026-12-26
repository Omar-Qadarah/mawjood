<?php

use App\Http\Middleware\EndInactiveSession;
use App\Http\Middleware\EnsureUserIsAdmin;
use App\Http\Middleware\RedirectManagementFromCustomerPages;
use App\Http\Middleware\RequireHttps;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        api: __DIR__ . '/../routes/api.php',
        commands: __DIR__ . '/../routes/console.php',
        health: '/up',
    )
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->respond(function (Response $response, Throwable $error, Request $request): Response {
            $code = (string) $response->getStatusCode();
            if (! in_array($code, ['403', '404', '500'], true)
                || $request->is('api/*') || $request->expectsJson()
                || ! str_starts_with((string) $response->headers->get('Content-Type'), 'text/html')) {
                return $response;
            }

            $language = $request->query('lang') === 'en' ? 'en' : 'ar';
            $copy = config('error_pages.'.$language);
            $response->setContent(view('error-page', compact('code', 'language', 'copy'))->render());
            $response->headers->set('Cache-Control', 'private, no-store');

            return $response;
        });

        $exceptions->shouldRenderJsonWhen(function (Request $request, Throwable $e) {
            return $request->is('api/*') || $request->expectsJson();
        });
    })
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'admin' => EnsureUserIsAdmin::class,
        ]);
        $middleware->append(RequireHttps::class);
        $middleware->web(append: [EndInactiveSession::class, RedirectManagementFromCustomerPages::class]);
        $middleware->api(append: [EndInactiveSession::class]);
        $middleware->statefulApi();
    })
    ->create();

