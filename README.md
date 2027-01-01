# Mawjood | موجود

Mawjood helps people in Jordan find a medicine before making a trip to the pharmacy. Customers can check medicine availability, reserve several medicines at one pharmacy, and get a pickup code once the pharmacy confirms the order. For card payments, the code appears after payment succeeds.

Mawjood is an Orange Coding Academy Masterpiece project. The site supports Arabic and English, with light and dark themes.

[First installation](#run-locally) · [Daily startup](#daily-startup) · [Phone and notifications](#phone-and-notifications) · [Tests](#tests)

## How it works

- **Customers** can search by medicine or active ingredient, use Smart Search for misspellings, and find nearby pharmacies on the map. They can also upload a prescription, track a reservation, and review the pharmacy after pickup.
- **Pharmacy owners** manage stock, batches, and expiry dates. They review reservations, verify pickup codes, and track sales and gross profit.
- **Admins** review pharmacy applications and changes, manage the medicine catalog and insurance companies, and monitor reservations and service fees.

## Daily startup

Already configured? Start MySQL or MariaDB, open PowerShell at the repository root and choose **one** web server. For a new checkout, complete [Run locally](#run-locally) first.

| Mode | Command from the repository root | Open |
| --- | --- | --- |
| Laravel with the local payment integration when enabled | `php backend/artisan serve --host=127.0.0.1 --port=8000` | [Port 8000](http://127.0.0.1:8000) |
| Laravel without automatic Stripe forwarding or reservation jobs | `php backend/artisan serve --without-payments` | [Port 8000](http://127.0.0.1:8000) |
| PHP with CLI OPcache | `composer --working-dir=backend run serve:fast` | [Port 8100](http://127.0.0.1:8100) |

For this copy, use the PHP loopback server instead of the former Apache launcher on 8012. The standalone `serve:fast` command does not forward Stripe events. Stop it with **Ctrl+C**. The separate Windows desktop launcher also uses 8100. Use one server at a time and match `APP_URL` to its origin.

For a shared demo, run the Stripe test listener, optimized PHP server, private Tailscale Serve proxy and reservation worker separately. Both devices must use the same HTTPS URL, also configured as APP_URL for Stripe returns. Use test cards only. Any active customer can pay for their own eligible confirmed booking in sandbox mode.

**Editing React or CSS?** Keep Laravel running on port 8000 and run `npm run dev` in a second terminal at the repository root. Browse the Laravel URL. Vite serves the assets. For a local demo or phone test, stop Vite and run `npm run build` from the root. This writes the compiled assets to `backend/public/build`.

## Run locally

The Laravel 12 API lives in `backend/`. The React 19 app lives in `front end/`. Vite builds the frontend into `backend/public/build`, so both run on the same URL.

You'll need PHP 8.2 or later, Composer, Node.js 22.12 or later, npm, and MySQL. The tested XAMPP MySQL service uses MariaDB 10.4.32 with PDO MySQL on 127.0.0.1:3317.

### 1. Install dependencies

From the project root, run these commands in PowerShell. Continue the remaining setup steps in the same terminal inside `backend/`.

```powershell
cd backend
composer run setup
```

The setup script installs locked Composer and npm packages and builds Vite. It leaves the application key and database untouched. The desktop launcher and local uploads are separate from the repository.

### 2. Configure a separate local database

Create an empty database and a database user limited to that database. Keep existing installations and backups separate. From `backend/`, create a new environment file and application key once per installation.

```powershell
if (Test-Path .env) { throw "An environment file already exists." }
Copy-Item .env.example .env
php artisan key:generate
```

Edit the existing values in `backend/.env` using the MySQL settings below. Replace the database name below if you use the optional data import. Set `DB_USERNAME` and `DB_PASSWORD` to your own local credentials.

```dotenv
APP_ENV=local
APP_DEBUG=false
APP_URL=http://127.0.0.1:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3317
DB_DATABASE=mawjood_local
DB_USERNAME=mawjood_local
SANCTUM_STATEFUL_DOMAINS=127.0.0.1:8000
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

### 5. Check the installation

1. Open the [medicine directory](http://127.0.0.1:8000/medicine-directory?lang=en). For the quick-start dataset, search for `Demo Paracetamol Tablets` and choose **Show pharmacies**.
2. Check the [Arabic pharmacy directory](http://127.0.0.1:8000/pharmacy-directory?lang=ar) and open the sample pharmacy.
3. If images are missing, check [Local directory images](#local-directory-images). If sign-in loops, check that the URL, port and session settings match step 2.

## Phone and notifications

For a phone, use the HTTPS address of a configured deployment. The loopback addresses above point to the device that opens them. Keep the same HTTPS origin when restarting the server so installed apps keep using the same address.

- **Android** — Open the site in Chrome and choose **Install app** or **Add to Home screen**.
- **iPhone** — Open it in Safari, choose **Share → Add to Home Screen**, then launch the saved icon.
- **Push** — Sign in from the installed app, enable device notifications in the menu and grant permission. Test with a dedicated demo account.

From `backend/`, generate the server keys **once** with `php artisan push:keys`. Keep the existing key file across restarts and deployments. Set `WEB_PUSH_SUBJECT` to a contact URI such as `mailto:admin@example.org` using your own address. Run the push worker in a separate terminal while the server is running.

```powershell
php artisan queue:work database --queue=push --sleep=5 --tries=1 --timeout=60
```

On Windows, `.\push-worker.ps1` from `backend/` also starts this worker. The scheduler and queue worker have separate roles. For scheduled tasks including pickup reminders, run `php artisan schedule:work` in another terminal with automatic payment jobs disabled and forward Stripe events separately if needed.

## Optional integrations

- **Redis** is optional for search suggestions. Use a dedicated loopback instance and set `MAWJOOD_DIRECTORY_PORT` and `MAWJOOD_DIRECTORY_SECRET` together. Keep this secret empty to read directly.

- **Stripe** runs in test mode. For automatic forwarding, on Windows you can place the trusted Stripe CLI executable at `backend/vendor/mawjood-tools/stripe.exe` (local only, checked first). Otherwise install Stripe CLI on PATH or set `STRIPE_CLI_PATH` in `backend/.env` to the full path of the executable, set `APP_ENV=local`, `STRIPE_RESERVATION_SANDBOX=true` and `STRIPE_RESERVATION_TEST_SECRET` in `backend/.env`, and clear any cached configuration. Run `php artisan serve` on `127.0.0.1:8000` and wait for the webhook readiness message. The command uses the CLI signing secret for this session. Restart after editing the environment. For manual forwarding, set `STRIPE_RESERVATION_TEST_WEBHOOK_SECRET` and forward events to `/api/v1/stripe/reservation-webhook`.
- **Prescription scanning** works with Gemini or a local Ollama model. Set `GEMINI_API_KEY` for Gemini or `OLLAMA_PRESCRIPTION_MODEL` for Ollama. Customers can review and correct the results before searching.
- **Google sign-in** uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `backend/.env`. For each enabled origin, register its exact redirect URI in Google Cloud under the Web application client. For example, use `http://127.0.0.1:8100/auth/google/callback` for the loopback server. Keep the client secret outside source control. The browser suite intercepts Google and never signs in to a live account.

Automatic Stripe forwarding works with the ordinary Laravel server on port 8000. With the sandbox active and the listener ready, this command also checks expired reservations and refunds every minute.

## Local directory images

A clean install uses the bundled public data. For a local-only directory, put overrides under
`backend/database/seeders/data/private/` using the same relative paths as the public JSON
and images. Only the local environment reads these files. Missing files fall back to the
public copies. Keep the private folder out of deployments and Git.

Run migrations before opening an existing installation. The governorate photo migration writes verified originals under `backend/storage/app/private/governorate-photos`. Back up the private storage directory together with the database. A SQL export alone does not contain the images.

With PHP GD and WebP enabled, run `php artisan directory:warm-images` from `backend` to prepare private previews. Keep previews in the storage of this installation. Never expose private storage as a web directory.

A local installation using the matching verified demo database can also load bundled WebP copies of the public directory photos if the original files are absent. These sample images are for local demonstrations. Their credits are in `backend/database/seeders/data/local-directory/manifest.json`. Git does not include the database, user uploads, identity documents or prescriptions.

## Optional public image delivery

Images use local storage by default. To serve selected public images via Cloudinary, upload approved public assets first. In `backend/.env`, set `CLOUDINARY_CLOUD_NAME` and map each local path to its public ID without the file extension. For example:

```dotenv
CLOUDINARY_PUBLIC_IMAGES='{"/api/v1/customer/governorates/Amman/photo":"mawjood/governorates/Amman"}'
```

Keep any `?v=` version in the path and omit `preview`. Enable `CLOUDINARY_PUBLIC_IMAGES_ENABLED=true` after verifying the mapping and refresh Laravel's configuration cache if in use. These values are visible to browsers. Never include secrets or private documents. Unmapped images and failed CDN loads use the original source.

## Security and privacy

- Keep `.env`, database exports, uploaded documents, logs and credentials outside Git and the web root. Use fictional data and synthetic images for demos. Keep account and provider secrets out of `VITE_*` variables.
- New installs encrypt session data. Keep the application key private and stable. When upgrading a site with `SESSION_ENCRYPT=false`, wait for active sessions to expire before switching to `true`. Existing unencrypted sessions cannot be read after the switch. Keep `SESSION_HTTP_ONLY=true` and `SESSION_SAME_SITE=lax` for the normal sign-in and payment return flows.
- Production disables debug output, requires HTTPS and enforces encrypted sessions and Secure, HttpOnly session cookies. Configure a TLS certificate and an HTTPS `APP_URL` before switching to production. If a proxy terminates TLS, configure [trusted proxies](https://laravel.com/docs/12.x/requests#configuring-trusted-proxies) for your infrastructure so Laravel recognizes HTTPS. Plain HTTP requests to the application receive 403 in production. Local loopback development still supports HTTP.
- Bind the demo to loopback. For a web server, expose only `backend/public`. Do not serve the repository root through Apache. Before public deployment, use HTTPS, `APP_ENV=production`, `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, and a dedicated database. See [Laravel deployment](https://laravel.com/docs/12.x/deployment) and [Sanctum SPA authentication](https://laravel.com/docs/12.x/sanctum#spa-authentication).
- Run `composer audit --locked` from `backend/` and `npm audit` from `front end/` before a release. Commit both lock files with dependency changes.

## Tests

Configure `backend/.env.testing` with a dedicated test user, its own application key, `DB_HOST=127.0.0.1`, `DB_PORT=3317`, `MAIL_MAILER=array` and disabled payment forwarding. Use the isolated MariaDB instance and create a separate database named `mawjoodsolidtest`. **The tests reset this database**, so keep it separate from your application data.

Create the test environment from the template only if it does not already exist. Set `APP_ENV=testing`, `DB_DATABASE=mawjoodsolidtest`, and credentials restricted to that schema. Generate the test key once with `php artisan key:generate --env=testing` from backend. Keep `APP_URL=http://127.0.0.1:8000` and `SANCTUM_STATEFUL_DOMAINS=127.0.0.1:8000` paired for PHPUnit. Playwright sets its own origin and generates a test push key under ignored storage. The Redis integration test requires a separate test Redis instance and skips when its secret is absent.

From the project root, run the following commands. Install Chromium once per Playwright version.

```powershell
cd "front end"
npx playwright install chromium
cd ..
php backend/tests/run-all.php
```

The PHP runner builds the frontend, runs the Node.js tests and PHPUnit, and starts a temporary server on port 8992 for Playwright. To use an installed Chrome browser instead of Chromium, set `$env:MAWJOOD_E2E_BROWSER_CHANNEL = "chrome"` before running it.

#### Dashboard demo data

After building the frontend, run `php "front end/tests/e2e/serve.php" --dashboard` from the project root. This resets **only** `mawjoodsolidtest`, seeds the dashboards, and serves the preview at `http://127.0.0.1:8992`. Open `/owner` or `/admin` using the test accounts defined in `front end/tests/e2e/serve.php`.

For the four-branch preview, sign in as `demo.owner.20261206@mawjood.example.test` using the Playwright owner test password. The demo uses synthetic inventory and sales for Al Narjes, Jasmine, Olive, and Coral. Generating the full scenario can take several minutes.

The preview includes the last 30 days and 30 days of simulated future outcomes in Amman time. Repeat this command after a reset to restore the demo. Regular browser tests omit the flag because they require empty reservation history.
