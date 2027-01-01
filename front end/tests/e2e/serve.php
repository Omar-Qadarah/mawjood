<?php

use App\Enums\PlatformRole;
use App\Models\Medicine;
use App\Models\Pharmacy;
use App\Models\User;
use Database\Seeders\DemoInventorySeeder;
use Database\Seeders\DemoMedicineSeeder;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Console\Output\ConsoleOutput;
use Tests\TestDatabaseLock;

chdir(__DIR__.'/../../../backend');
require 'vendor/autoload.php';

$database = TestDatabaseLock::DATABASE;
$environment = [
    'APP_ENV' => 'testing',
    'APP_URL' => 'http://127.0.0.1:8992',
    'APP_CONFIG_CACHE' => 'bootstrap/cache/config.playwright.php',
    'DB_CONNECTION' => 'mysql',
    'DB_DATABASE' => $database,
    'DB_URL' => '',
    'BCRYPT_ROUNDS' => '4',
    'SANCTUM_STATEFUL_DOMAINS' => '127.0.0.1:8992',
    'SESSION_DRIVER' => 'file',
    'SESSION_COOKIE' => 'solid_playwright_session',
    'SESSION_DOMAIN' => '(null)',
    'SESSION_SECURE_COOKIE' => 'false',
    'CACHE_STORE' => 'array',
    'MAIL_MAILER' => 'array',
    // Isolate push jobs from the live worker and never read the site's signing key.
    'QUEUE_CONNECTION' => 'database',
    'DB_QUEUE_CONNECTION' => 'mysql',
    'WEB_PUSH_KEY_PATH' => getcwd().'/storage/framework/testing/browser-push.key',
    'STRIPE_RESERVATION_SANDBOX' => 'false',
    // The browser intercepts the OAuth prompt and returns a cancellation.
    'GOOGLE_CLIENT_ID' => 'browser-test-client',
    'GOOGLE_CLIENT_SECRET' => 'browser-test-fixture',
    'GEMINI_API_KEY' => '(null)',
    'OPENAI_API_KEY' => '(null)',
    'PHOTON_SEARCH_URL' => 'http://127.0.0.1:1/api/',
];

foreach ($environment as $key => $value) {
    putenv("$key=$value");
    $_ENV[$key] = $_SERVER[$key] = $value;
}

TestDatabaseLock::acquireSuite();
(new Illuminate\Filesystem\Filesystem)->ensureDirectoryExists('storage/framework/testing/browser/sessions');

$app = require 'bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
// Seed photos into the same isolated disk as the browser server.
config(['filesystems.disks.local.root' => storage_path('framework/testing/browser/private')]);

$output = new ConsoleOutput();
if (! is_file(config('push.key_path')) && Artisan::call('push:keys', [], $output) !== 0) {
    exit(1);
}
$output->writeln('Playwright database: '.$database);

// Browser scenarios expect a clean reservation history on every run.
if (!$app->environment('testing') || DB::getDriverName() !== 'mysql'
    || DB::getDatabaseName() !== TestDatabaseLock::DATABASE
    || DB::selectOne('SELECT DATABASE() AS current_db')->current_db !== TestDatabaseLock::DATABASE) {
    throw new RuntimeException('Refusing to reset any database except the isolated browser test database.');
}

if (Artisan::call('migrate:fresh', ['--force' => true], $output) !== 0) {
    exit(1);
}

DB::transaction(function (): void {
    foreach (['admin', 'owner', 'customer', 'live'] as $role) {
        $user = User::firstOrNew(['email' => "playwright-$role@example.test"]);
        $user->forceFill([
            'name' => 'Playwright '.ucfirst($role),
            'password' => 'Playwright-test1!',
            'locale' => 'en',
            'platform_role' => $role === 'admin' ? PlatformRole::Admin : PlatformRole::Customer,
            'is_active' => true,
        ])->save();
    }

    app(DemoMedicineSeeder::class)->run();
    app(DemoInventorySeeder::class)->run();

    // A bilingual package that the owner can still add to stock.
    Medicine::create([
        'name_en' => 'Panadol Tablet', 'name_ar' => 'بانادول أقراص',
        'generic_name_en' => 'Paracetamol', 'generic_name_ar' => 'باراسيتامول',
        'brand_name' => 'Panadol', 'manufacturer_name' => 'Browser test',
        'dosage_form' => 'tablet', 'route' => 'oral', 'strength_text' => '500 mg',
        'pack_size' => 24, 'pack_unit' => 'tablet', 'dispensing_class' => 'otc',
        'search_normalized' => 'panadol بانادول', 'catalog_status' => 'active',
    ]);

    app(\Database\Seeders\HomeContentSeeder::class)->run();

    $owner = User::where('email', 'playwright-owner@example.test')->sole();
    $pharmacy = Pharmacy::where('license_no', 'MAWJOOD-DEMO-STOCK')->sole();
    // Keep activity search and drill-down independent of other browser tests.
    App\Models\AuditLog::forceCreate([
        'actor_id' => User::where('email', 'playwright-admin@example.test')->sole()->id,
        'action' => 'pharmacy.updated', 'subject_type' => Pharmacy::class, 'subject_id' => $pharmacy->id,
        'old_values' => ['address' => 'Previous address'], 'new_values' => ['address' => $pharmacy->address],
        'created_at' => now(),
    ]);
    $owner->pharmacies()->syncWithoutDetaching([$pharmacy->id => ['role' => 'owner', 'is_active' => true]]);
});

if (in_array('--dashboard', $argv, true)) {
    app(\Database\Seeders\DashboardDemoSeeder::class)->setContainer($app)->run();
}

// Match the fast local preview in the test server without changing the system php.ini.
// Laravel forwards $_ENV to the child when --no-reload is set.
if (! extension_loaded('Zend OPcache') && ! php_ini_scanned_files()
    && is_file(ini_get('extension_dir').DIRECTORY_SEPARATOR.'php_opcache.dll')) {
    $_ENV['PHP_INI_SCAN_DIR'] = base_path('php');
}

exit(Artisan::call('serve', ['--host' => '127.0.0.1', '--port' => 8992, '--tries' => 1, '--no-reload' => true], $output));
