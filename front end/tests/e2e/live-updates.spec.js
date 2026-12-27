import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

async function api(page, path, method = 'GET', data) {
    return page.evaluate(async ({ path, method, data }) => {
        const token = document.cookie.split('; ').find(v => v.startsWith('XSRF-TOKEN='));
        const result = await fetch('/api/v1' + path, {
            method, body: JSON.stringify(data),
            headers: { Accept: 'application/json', 'Content-Type': 'application/json',
                'X-XSRF-TOKEN': decodeURIComponent(token?.slice(11) ?? '') },
        });
        const body = await result.json();
        if (!result.ok) throw new Error(path + ' ' + result.status + ' ' + body.message);
        return body;
    }, { path, method, data });
}

test('customer, owner and admin see reservation changes without navigation', async ({ browser, baseURL }) => {
    test.setTimeout(90000);
    const contexts = [];
    async function session(role, target) {
        const context = await browser.newContext({ baseURL });
        contexts.push(context);
        await context.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
        if (role === 'admin') await context.addInitScript(() => {
            localStorage.setItem('mawjood.admin.dashboard.v2', JSON.stringify({ order: ['bookingCustomers'], hidden: ['pending'] }));
        });
        const page = await context.newPage();
        await page.goto(target);
        await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL(url => url.pathname === target);
        await api(page, '/live-updates');
        return page;
    }
    async function tab(page, path) {
        const next = await page.context().newPage();
        await next.goto(path);
        return next;
    }
    let releaseBooking;
    try {
        // Other scenarios may already have bookings and unread alerts on the shared customer.
        const customer = await session('live', '/my-reservations');
        const owner = await session('owner', '/owner');
        const admin = await session('admin', '/admin');
        const inventory = await tab(owner, '/owner?view=inventory&lang=en');
        const alerts = await tab(owner, '/owner?view=my-pharmacies&lang=en');
        const dashboard = await tab(owner, '/owner?view=dashboard&lang=en');
        const { data } = await api(owner, '/pharmacy-operations/inventory-items?all_owned=1');
        const item = data.find(row => row.medicine.name_en === 'Demo Paracetamol Tablets');
        const stock = inventory.getByText(String(item.available_quantity), { exact: true }).first();
        await expect(stock).toBeVisible();
        const pages = [owner, admin, dashboard, customer, inventory];
        for (const page of pages) await page.evaluate(() => { window.stillHere = true; });
        const metric = page => page.locator(page === admin ? '[data-card="bookingCustomers"] strong .metric-label' : '[data-card="pending"] strong .metric-label');
        await expect(metric(admin)).toHaveText(/^\d+$/, { timeout: 12000 });
        const bookers = Number(await metric(admin).innerText());
        await expect(metric(dashboard)).toHaveText('0', { timeout: 12000 });
        const { data: booking } = await api(customer, '/reservations', 'POST', {
            pharmacy_id: item.pharmacy.id, idempotency_key: randomUUID(), items: [{ inventory_item_id: item.id, quantity: 1 }],
        });
        releaseBooking = async () => {
            await customer.context().setOffline(false);
            await api(customer, '/reservations/' + booking.id + '/cancel', 'POST', { reason: 'ordered_by_mistake' });
        };
        await alerts.locator('.incoming-reservation-link').filter({ hasText: booking.code }).click({ timeout: 15000 });
        await expect(alerts.locator('.owner-contact')).toContainText('playwright-live@example.test');
        await alerts.close();
        const entry = customer.locator('#pickup-' + booking.id);
        await expect(entry).toContainText('Awaiting pharmacy confirmation', { timeout: 15000 });
        await expect(owner.locator('body')).toContainText(booking.code, { timeout: 15000 });
        await expect(metric(admin)).toHaveText(String(bookers + 1), { timeout: 15000 });
        await expect(metric(dashboard)).toHaveText('1', { timeout: 15000 });
        const detail = await tab(customer, '/my-reservations?reservation=' + booking.id + '&lang=en');
        await expect(detail.locator('body')).toContainText('Awaiting pharmacy confirmation', { timeout: 15000 });
        await expect(customer.locator('.reference-alert-count')).toHaveText('1', { timeout: 15000 });
        await customer.context().setOffline(true);
        await expect.poll(() => customer.evaluate(() => navigator.onLine)).toBe(false);
        await api(owner, '/pharmacy-operations/reservations/' + booking.id, 'PATCH', { status: 'confirmed' });
        await expect(metric(dashboard)).toHaveText('0', { timeout: 15000 });
        await expect(entry).toContainText('Awaiting pharmacy confirmation');
        await customer.context().setOffline(false);
        await expect(customer.locator('.booking-live-notice')).toContainText('Your reservation was confirmed', { timeout: 15000 });
        await expect(entry).toContainText('Confirmed by pharmacy', { timeout: 15000 });
        await expect(detail.locator('body')).toContainText('Confirmed by pharmacy', { timeout: 15000 });
        await expect(customer.locator('.reference-alert-count')).toHaveText('2', { timeout: 12000 });
        await customer.locator('.reference-alert-trigger').click();
        await expect(customer.locator('.reference-alert-list')).toContainText('Your reservation was confirmed');
        await expect(inventory.getByText(String(item.available_quantity - 1), { exact: true }).first()).toBeVisible({ timeout: 15000 });
        await expect(metric(dashboard)).toHaveText('0', { timeout: 15000 });
        await expect(metric(admin)).toHaveText(String(bookers + 1));
        await expect(customer.locator('.reference-alert-row')).toHaveCount(2);
        await expect(customer.locator('.reference-alert-row').filter({ hasText: 'Your reservation was confirmed' })).toHaveCount(1);
        const category = customer.getByLabel('Notification type');
        const filtered = customer.waitForResponse(r => r.url().includes('/customer/notifications?') && r.url().includes('category=payments'));
        await category.selectOption('payments');
        expect((await filtered).ok()).toBe(true);
        await expect(customer.locator('.reference-alert-row')).toHaveCount(0);
        await category.selectOption('bookings');
        await expect(customer.locator('.reference-alert-list')).toContainText('Your reservation was confirmed');
        await expect(customer.locator('.reference-alert-count')).toHaveText('2');
        for (const [session, path] of [[owner, '/owner?view=reservations&lang=en'], [admin, '/admin?section=reservations&lang=en']]) {
            const archive = await tab(session, path);
            const filter = archive.getByLabel('Payment status', { exact: true });
            await expect(filter).toBeVisible();
            await archive.evaluate(() => { window.stillHere = true; });
            const review = archive.waitForResponse(r => r.url().includes('/reservations?') && r.url().includes('payment=review'));
            await filter.selectOption('review');
            expect((await review).ok()).toBe(true);
            await expect(filter).toHaveValue('review');
            pages.push(archive);
        }
        for (const page of pages) expect(await page.evaluate(() => window.stillHere)).toBe(true);
    } finally {
        try {
            // A failed assertion must not leave a matching reservation for the next checkout.
            await releaseBooking?.();
        } finally {
            await Promise.all(contexts.map(context => context.close()));
        }
    }
});
