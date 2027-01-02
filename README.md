# Mawjood | موجود

Mawjood is an Orange Coding Academy Masterpiece project. Find a medicine in Jordan, compare nearby pharmacies and reserve the exact pack for pickup.

يتيح **موجود** البحث عن الدواء بالاسم أو المادة الفعالة أو الباركود، واختيار العبوة ومقارنة الصيدليات القريبة ومتابعة الحجز حتى الاستلام.

![Mawjood home page with a medicine search and pharmacy map in Amman](docs/gallery/home-en.jpg)

[Capstone report (PDF, 15 pages)](resources/Mawjood-Capstone.pdf) · [PowerPoint (15 slides)](resources/Presentation/Mawjood-Install.pptx?raw=true) · [Database diagram (SVG)](resources/Mawjood-ERD.svg) · [PDF](resources/Mawjood-ERD.pdf)

[Quick start](#quick-start) · [Screens](#screens) · [Development](#development) · [Testing](#testing)

## From search to pickup

| Who | What they can do |
| --- | --- |
| Customer | Choose a strength and pack size, compare pharmacy availability, save favorites, reserve and track pickup. |
| Pharmacy owner | Manage branches, prices, batches and expiry dates. Review reservations, prepare orders and confirm pickup. |
| Administrator | Review pharmacy applications and proposed changes, manage the medicine catalog and maintain insurance listings. |

## Screens

[Download the desktop and mobile screens as one SVG](resources/Figma/Mawjood.svg) (27 MB).

These Chrome screenshots use fictional demo records. The desktop examples show the English interface in light mode. The phone examples show Arabic in dark mode.

| Browse medicines | Find a pharmacy |
| --- | --- |
| ![Medicine directory with catalog search](docs/gallery/medicine-directory-en.jpg) | ![Pharmacy directory with filters](docs/gallery/pharmacy-directory-en.jpg) |

| الرئيسية | دليل الأدوية | دليل الصيدليات | تسجيل الدخول |
| --- | --- | --- | --- |
| ![الخريطة والبحث](docs/gallery/home-ar.jpg) | ![اختيار الدواء والعبوة](docs/gallery/medicine-directory-ar.jpg) | ![تصفّح الصيدليات](docs/gallery/pharmacy-directory-ar.jpg) | ![تسجيل الدخول](docs/gallery/login-ar.jpg) |

## Quick start

Use PHP 8.2+, Composer, Node.js 22.12+, npm and MySQL. The demo was tested with XAMPP's MariaDB 10.4.32 using PDO MySQL on port **3317**. Enable PHP GD with WebP support for image previews.

### 1. Install and build

In PowerShell, start at the repository root. Keep the terminal in `backend` for the remaining setup steps.

```powershell
cd backend
composer run setup
if (Test-Path .env) { throw "Keep your existing environment file and key." }
Copy-Item .env.example .env
php artisan key:generate
```

The setup script installs the locked PHP and JavaScript dependencies and builds the React app. Generate a key only for a fresh installation.

### 2. Connect an empty demo database

Create a database named `mawjood_local` and an account restricted to that database. In `backend/.env`, set `DB_USERNAME` and `DB_PASSWORD` to its credentials and verify these settings.

```dotenv
APP_ENV=local
APP_DEBUG=false
APP_URL=http://127.0.0.1:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3317
DB_DATABASE=mawjood_local
SANCTUM_STATEFUL_DOMAINS=127.0.0.1:8000
SESSION_ENCRYPT=true
MAIL_MAILER=array
STRIPE_RESERVATION_SANDBOX=false
```

Set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` temporarily in the same file. Use a fictional address under `example.test` and a unique password. The admin seeder grants administrator privileges and resets the password for the supplied address.

### 3. Load the demo and start the server

```powershell
php artisan migrate
php artisan db:seed --class=AdminUserSeeder
php artisan db:seed --class=DemoMedicineSeeder
php artisan db:seed --class=DemoInventorySeeder
php artisan db:seed --class=DemoDirectoryImageSeeder
php artisan serve --host=127.0.0.1 --port=8000
```

Remove the three temporary admin values after seeding. Open [Mawjood](http://127.0.0.1:8000), search for **Demo Paracetamol Tablets** in the [medicine directory](http://127.0.0.1:8000/medicine-directory?lang=en), select a pack and choose **Show pharmacies**.

Customers and owners use [Sign in](http://127.0.0.1:8000/login). Administrators use [Admin sign in](http://127.0.0.1:8000/admin/login).

## Development

- **Backend** — Laravel 12 handles authorization, inventory, reservations and payments. Serve only `backend/public`.
- **Frontend** — React 19, Redux Toolkit, RTK Query and Axios share the Laravel origin. Run `npm run dev` from the repository root in a second terminal for live edits. Run `npm run build` after stopping Vite to refresh the compiled assets.
- **Mobile** — Camera scanning requires a secure browser context. Use HTTPS for a phone demo. Keep the demo link, access token and QR code private.
- **Optional services** — Redis can cache search suggestions. Stripe sandbox, Google sign-in, browser notifications and external image delivery require separate configuration. The basic demo works without them.

### Directory data and privacy

The public installation includes sample records and bundled images. With `APP_ENV=local`, the directory loaders look under `backend/database/seeders/data/private/` first and fall back to the corresponding public files. Preserve the same relative filenames. Keep the private directory out of deployments.

Back up the database and uploaded files together. Keep environment files, credentials, prescriptions, local exports and private screenshots out of Git. Only use synthetic data in public examples.

## Testing

The test runner resets the test database. Configure `backend/.env.testing` with `APP_ENV=testing`, a separate application key and a dedicated account limited to `mawjoodsolidtest` on `127.0.0.1:3317`. Keep the URL and stateful domain paired on port 8000. Never use the demo or production database for this suite.

From the repository root, run the following commands.

```powershell
cd "front end"
npx playwright install chromium
cd ..
php backend/tests/run-all.php
```

The runner builds the frontend, runs Node.js tests and PHPUnit, then serves the browser tests on port 8992. Set `$env:MAWJOOD_E2E_BROWSER_CHANNEL = "chrome"` to use installed Chrome.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Map rendering uses [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/).
