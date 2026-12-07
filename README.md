# Mawjood Admin Dashboard

Mawjood connects customers with pharmacies that have medicine in stock. This Laravel 12 and React dashboard is the administrative part of the Orange Coding Academy Masterpiece project.

## Project layout

- `backend/` contains Laravel, API routes, database migrations, Blade templates, and tests.
- `front end/` contains React and Vite. Vite builds into `backend/public/build`, so the pages and API share a single origin for session authentication.

## Run locally

1. From the project root, run `npm --prefix "front end" ci` and `npm --prefix "front end" run build`. Then enter `backend/` and run `composer install`. Run the remaining PHP commands from `backend/`.
2. Copy `.env.example` to `.env` and run `php artisan key:generate`.
3. Create a MySQL or MariaDB database. Set `DB_CONNECTION=mysql` and the database name, host, port, and credentials in `.env`.
4. Run `php artisan migrate`.
5. Set `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in your local `.env`. Then run these seeders in order.

   ```sh
   php artisan db:seed --class=AdminUserSeeder
   php artisan db:seed --class=DemoMedicineSeeder
   php artisan db:seed --class=DemoInventorySeeder
   ```

6. Run `php artisan serve --host=127.0.0.1 --port=8000`. Open [the admin sign-in](http://127.0.0.1:8000/login) and use the admin credentials you set above.

For React hot reload, run `npm --prefix "front end" run dev` from the project root in a separate terminal and keep browsing the Laravel URL. For Apache, use `backend/public` as the document root.

Customer signup is available at `/signup`. API clients calling `POST /api/v1/auth/register` must send `password_confirmation` matching `password`.

Admin password reset links expire after 10 minutes. Set `APP_URL` to your browser-facing Mawjood URL. Configure a mail transport to deliver reset links to an inbox. With the local `MAIL_MAILER=log` setting, use Laravel's log to find the test email.

On XAMPP, use `C:\xampp\php\php.exe` in place of `php` if PHP is missing from your PATH.

## Dashboard modules

| Section | Admin actions |
| --- | --- |
| Overview | See pharmacy status, customer and owner counts, recent pharmacy changes, and sites on the Jordan map. |
| Pharmacies | Search and filter, create, view, edit, approve, and delete eligible records. |
| Customers | Search, filter, create, view, edit, and delete eligible customer records. |
| Medicines | Search and manage medicine packages, active ingredients, and strengths. |
| Reservations | Filter by status and review reservation details. |

The React dashboard uses the session-authenticated Laravel APIs in `backend/routes/api.php`. Inventory listings with batch or reservation history can be unlisted. Their relationships preserve the historical records.

## Pharmacy owner portal

Open [the owner portal](http://127.0.0.1:8000/owner) and sign in with a customer account. Register a pharmacy if the account has no owner membership yet. Submitted pharmacies start as pending and require admin approval before they appear in public search.

- **Overview** links to pending reservations, low-stock listings, and batches expiring within 30 days for the selected pharmacy.
- **Reservations** lets owners inspect allocations, view attached prescriptions, confirm or reject pending requests, cancel reservations, and complete pickup with the customer's code.
- **Inventory** lets owners manage package listings, record batch receipts, count corrections and write-offs, and check low stock and expiry. Listings with stock or reservation history can be unlisted.
- **Edit pharmacy** updates the selected pharmacy’s contact details, map location and opening hours.
- **Profile settings** in the account menu lets owners update their account name, profile photo and password.

## Tests

Create a dedicated MySQL or MariaDB schema named **mawjood_phpunit_test** before running the suites. PHPUnit refreshes this schema. Playwright applies pending migrations and seeds test accounts and stock.

After installing Composer and frontend dependencies and running `npx playwright install chromium` from `front end/`, run both suites from the project root:

```sh
php backend/tests/run-all.php
```

The command verifies the test database, builds the frontend, and runs PHPUnit and Playwright. It builds first because some PHPUnit tests render pages that need the Vite manifest. It stops on the first failure. All three test commands share a database lock. If a run already holds it, the next command exits before touching the schema. Playwright starts its own Laravel server on port 8892. To use an installed Chrome browser, set `MAWJOOD_E2E_BROWSER_CHANNEL=chrome` before running the command.

After building the frontend, run a single suite with `php artisan test` from `backend/` or `npm --prefix "front end" run test:e2e` from the project root.

Run the lock interruption regression on its own with `php backend/tests/test-lock-interruption.php`. It uses advisory locks on the test schema and runs without migrations or fixtures.

For a short demo, sign in, show the overview, approve a pending pharmacy, search the medicine catalog, and open a pharmacy’s inventory batches. Sign out from the sidebar.
