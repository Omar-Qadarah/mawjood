# Mawjood | موجود

Mawjood helps people in Jordan find a medicine before making a trip to the pharmacy. Customers can compare prices and availability, reserve several medicines at one pharmacy, and get a pickup code once the pharmacy confirms the order. For card payments, the code appears after payment succeeds.

Mawjood is an Orange Coding Academy Masterpiece project. The site supports Arabic and English, with light and dark themes.

## Local directory images

Run migrations before opening an existing installation. The governorate photo migration writes verified originals under `backend/storage/app/private/governorate-photos`. Back up the private storage directory together with the database. A SQL export alone does not contain the images.

With PHP GD and WebP enabled, run `php artisan directory:warm-images` from `backend` to prepare private previews. For the local XAMPP demo at `http://127.0.0.1:8000`, start Apache on port 80 and run the following command once to configure the preview folder. Repeat it after importing files directly outside the application.

```powershell
php artisan directory:warm-images --apache-root=C:/xampp/htdocs
```

After setup, saving or publishing a pharmacy or medicine photo starts a separate PHP CLI process after the transaction commits. It refreshes only the affected record. Keep PHP CLI and `proc_open` available.

The dedicated `mawjood-directory` folder contains only derived directory images and requires Apache to honor its local access rules. Keep it on the demo machine. The application falls back to the original routes when Apache is offline. Never expose private storage as a web directory.

A local installation using the matching verified demo database can also load bundled WebP copies of the public directory photos if the original files are absent. These sample images are for local demonstrations. Their credits are in `backend/database/seeders/data/local-directory/manifest.json`. Git does not include the database, user uploads, identity documents or prescriptions.

## Optional public image delivery

Images use local storage by default. To serve selected public images via Cloudinary, upload approved public assets first. In `backend/.env`, set `CLOUDINARY_CLOUD_NAME` and map each local path to its public ID without the file extension. For example:

```dotenv
CLOUDINARY_PUBLIC_IMAGES='{"/api/v1/customer/governorates/Amman/photo":"mawjood/governorates/Amman"}'
```

Keep any `?v=` version in the path and omit `preview`. Enable `CLOUDINARY_PUBLIC_IMAGES_ENABLED=true` after verifying the mapping and refresh Laravel's configuration cache if in use. These values are visible to browsers. Never include secrets or private documents. Unmapped images and failed CDN loads use the original source.

## How it works

- **Customers** can search by medicine or active ingredient, use Smart Search for misspellings, and find nearby pharmacies on the map. They can also upload a prescription, track a reservation, and review the pharmacy after pickup.
- **Pharmacy owners** manage stock, batches, and expiry dates. They review reservations, verify pickup codes, and track sales and gross profit.
- **Admins** review pharmacy applications and changes, manage the medicine catalog and insurance companies, and monitor reservations and service fees.

## Run locally

The Laravel 12 API lives in `backend/`. The React 19 app lives in `front end/`. Vite builds the frontend into `backend/public/build`, so both run on the same URL.

You'll need PHP 8.2 or later, Composer, Node.js 22.12 or later, npm, and MySQL or MariaDB.

### 1. Install dependencies

From the project root, run these commands in PowerShell.

```powershell
npm --prefix "front end" ci
npm run build
cd backend
composer install
```

### 2. Configure a separate local database

Use an empty database and a database user limited to that database. Keep existing installations and backups separate. From `backend/`, create a new environment file and application key once per installation.

```powershell
if (Test-Path .env) { throw "An environment file already exists." }
Copy-Item .env.example .env
php artisan key:generate
```

Edit the existing values in `backend/.env` and uncomment the MySQL settings. Replace the database name below if you use the optional data import. Set `DB_USERNAME` and `DB_PASSWORD` to your own local credentials.

```dotenv
APP_ENV=local
APP_DEBUG=false
APP_URL=http://127.0.0.1:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=mawjood_local
SESSION_COOKIE=mawjood_local_session
SESSION_ENCRYPT=true
MAIL_MAILER=array
STRIPE_RESERVATION_SANDBOX=false
```

For the quick start only, choose a unique `ADMIN_EMAIL` under `example.test`, an `ADMIN_NAME` and a strong `ADMIN_PASSWORD`. Add all three to the local environment before running `AdminUserSeeder`. This seeder resets the password and grants admin access to the matching email. Remove the three values after setup.

If you change the web port, update `APP_URL` and set `SANCTUM_STATEFUL_DOMAINS` to the exact host and port, for example `127.0.0.1:8896`. Use a different session cookie name for each local installation and a separate browser profile for simultaneous demos. Run `php artisan config:clear` after changing cached configuration.

### 3. Choose one dataset

**Quick start from GitHub** — Run these commands on an empty database. This creates fictional packs, a generic package illustration, a sample pharmacy and twelve governorate images. Search for `Demo Paracetamol Tablets`.

```powershell
php artisan migrate
php artisan db:seed --class=AdminUserSeeder
php artisan db:seed --class=DemoMedicineSeeder
php artisan db:seed --class=DemoInventorySeeder
php artisan db:seed --class=DemoDirectoryImageSeeder
```

**Optional local demo SQL** — If you received the separate sanitized SQL export, import it into an empty database on a separate local server. Skip the quick-start commands. The bundled medicine photos require `APP_ENV=local` and the database name `mawjood_verified_20261130`. If that name is already in use, choose a separate MariaDB instance and port. Never overwrite the existing database. Follow the instructions supplied with the export to activate the sample accounts. Run `php artisan migrate:status` to confirm all migrations have run. Search for `Panadol`.

### 4. Start the app

```powershell
php artisan serve --host=127.0.0.1 --port=8000
```

Open [Mawjood](http://127.0.0.1:8000). The production assets built in step 1 are sufficient. You can [create a customer account](http://127.0.0.1:8000/signup), [register a pharmacy](http://127.0.0.1:8000/for-pharmacies), or [sign in as an admin](http://127.0.0.1:8000/admin/login). Customers and pharmacy owners use `/login`. The protected `/admin` link takes guests to the administrator sign-in page and returns them to the requested section.

### Security and privacy

- Keep `.env`, database exports, uploaded documents, logs and credentials outside Git and the web root. Use fictional data and synthetic images for demos. Keep account and provider secrets out of `VITE_*` variables.
- New installs encrypt session data. Keep the application key private and stable. When upgrading a site with `SESSION_ENCRYPT=false`, wait for active sessions to expire before switching to `true`. Existing unencrypted sessions cannot be read after the switch. Keep `SESSION_HTTP_ONLY=true` and `SESSION_SAME_SITE=lax` for the normal sign-in and payment return flows.
- Production disables debug output, requires HTTPS and enforces encrypted sessions and Secure, HttpOnly session cookies. Configure a TLS certificate and an HTTPS `APP_URL` before switching to production. If a proxy terminates TLS, configure [trusted proxies](https://laravel.com/docs/12.x/requests#configuring-trusted-proxies) for your infrastructure so Laravel recognizes HTTPS. Plain HTTP requests to the application receive 403 in production. Local loopback development still supports HTTP.
- Bind the demo to loopback. For a web server, expose only `backend/public`. Do not serve the repository root through Apache. Before public deployment, use HTTPS, `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, and a dedicated database. See [Laravel deployment](https://laravel.com/docs/12.x/deployment) and [Sanctum SPA authentication](https://laravel.com/docs/12.x/sanctum#spa-authentication).
- Run `composer audit --locked` from `backend/` and `npm audit` from `front end/` before a release. Commit both lock files with dependency changes.

## Development server

With the local Stripe sandbox configured, `php artisan serve` starts webhook forwarding and checks for expired reservations and refunds once a minute. To run the full scheduler including pickup reminders, use `php artisan serve --without-payments` with `php artisan schedule:work` and forward webhooks separately. For frontend development, run `npm run dev` from the project root and keep using the Laravel URL.

## Optional integrations

- **Stripe** runs in test mode. For automatic forwarding, install Stripe CLI on PATH, set `APP_ENV=local`, `STRIPE_RESERVATION_SANDBOX=true` and `STRIPE_RESERVATION_TEST_SECRET` in `backend/.env`, and clear any cached configuration. Run `php artisan serve` on `127.0.0.1:8000` and wait for the webhook readiness message. The command uses the CLI signing secret for this session. Restart after editing the environment. For manual forwarding, set `STRIPE_RESERVATION_TEST_WEBHOOK_SECRET` and forward events to `/api/v1/stripe/reservation-webhook`.
- **Prescription scanning** works with Gemini or a local Ollama model. Set `GEMINI_API_KEY` for Gemini or `OLLAMA_PRESCRIPTION_MODEL` for Ollama. Customers can review and correct the results before searching.

## Tests

Use an isolated MySQL instance and create a separate database named `mawjood_phpunit_test`. **The tests reset this database**, so keep it separate from your application data.

From the project root, run the following commands. Install Chromium once per Playwright version.

```powershell
cd "front end"
npx playwright install chromium
node --test tests/dashboard-layout.test.mjs tests/owner-filters.test.mjs tests/public-images.test.mjs
cd ..
php backend/tests/run-all.php
```

The PHP runner builds the frontend, runs PHPUnit, and starts a temporary server on port 8892 for Playwright. To use an installed Chrome browser instead of Chromium, set `$env:MAWJOOD_E2E_BROWSER_CHANNEL = "chrome"` before running it.
