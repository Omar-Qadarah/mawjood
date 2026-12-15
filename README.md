# Mawjood | موجود

Mawjood helps people in Jordan find a medicine before making a trip to the pharmacy. Customers can compare prices and availability, reserve several medicines at one pharmacy, and get a pickup code once the pharmacy confirms the order. For card payments, the code appears after payment succeeds.

Mawjood is an Orange Coding Academy Masterpiece project. The site supports Arabic and English, with light and dark themes.

## Local directory images

Run migrations before opening an existing installation. The governorate photo migration writes verified originals under `backend/storage/app/private/governorate-photos`. Back up the private storage directory together with the database. A SQL export alone does not contain the images.

With PHP GD and WebP enabled, run `php artisan directory:warm-images` from `backend` to prepare private previews. For the local XAMPP demo at `http://127.0.0.1:8000`, start Apache on port 80 and run the following command after importing or changing the demo images.

```powershell
php artisan directory:warm-images --apache-root=C:/xampp/htdocs
```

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

### 2. Set up the database

Create an empty database. On a fresh install, copy `.env.example` to `.env` and generate the application key.

```powershell
Copy-Item .env.example .env
php artisan key:generate
```

In `backend/.env`, set `APP_URL=http://127.0.0.1:8000` and `DB_CONNECTION=mysql`. Fill in the database host, port, name, username, and password. Add `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` for the first admin account. Keep this file private.

### 3. Start the app

Run the following from `backend/`. The sample data includes fictional packs with a generic package illustration, a demo pharmacy and twelve governorate images. The image seeder is for a fresh local database. It needs neither Apache nor GD.

```powershell
php artisan migrate
php artisan db:seed --class=AdminUserSeeder
php artisan db:seed --class=DemoMedicineSeeder
php artisan db:seed --class=DemoInventorySeeder
php artisan db:seed --class=DemoDirectoryImageSeeder
php artisan serve --host=127.0.0.1 --port=8000
```

Open [Mawjood](http://127.0.0.1:8000) and search for `Demo Paracetamol Tablets`. You can [create a customer account](http://127.0.0.1:8000/signup), [register a pharmacy](http://127.0.0.1:8000/for-pharmacies), or [sign in as an admin](http://127.0.0.1:8000/admin/login). Customers and pharmacy owners use `/login`. The protected `/admin` link takes guests to the administrator sign-in page and returns them to the requested section.

With the local Stripe sandbox configured, `php artisan serve` starts webhook forwarding and checks for expired reservations and refunds once a minute. To run the full scheduler including pickup reminders, use `php artisan serve --without-payments` with `php artisan schedule:work` and forward webhooks separately. For frontend development, run `npm run dev` from the project root and keep using the Laravel URL.

## Optional integrations

- **Stripe** runs in test mode. For automatic forwarding, install Stripe CLI on PATH, set `APP_ENV=local`, `STRIPE_RESERVATION_SANDBOX=true` and `STRIPE_RESERVATION_TEST_SECRET` in `backend/.env`, and clear any cached configuration. Run `php artisan serve` on `127.0.0.1:8000` and wait for the webhook readiness message. The command uses the CLI signing secret for this session. Restart after editing the environment. For manual forwarding, set `STRIPE_RESERVATION_TEST_WEBHOOK_SECRET` and forward events to `/api/v1/stripe/reservation-webhook`.
- **Prescription scanning** works with Gemini or a local Ollama model. Set `GEMINI_API_KEY` for Gemini or `OLLAMA_PRESCRIPTION_MODEL` for Ollama. Customers can review and correct the results before searching.

## Tests

Create a separate database named `mawjood_phpunit_test`. **The tests reset this database**, so keep it separate from your application data.

From the project root, run the following commands. Install Chromium once per Playwright version.

```powershell
cd "front end"
npx playwright install chromium
node --test tests/dashboard-layout.test.mjs tests/owner-filters.test.mjs
cd ..
php backend/tests/run-all.php
```

The PHP runner builds the frontend, runs PHPUnit, and starts a temporary server on port 8892 for Playwright. To use an installed Chrome browser instead of Chromium, set `$env:MAWJOOD_E2E_BROWSER_CHANNEL = "chrome"` before running it.
