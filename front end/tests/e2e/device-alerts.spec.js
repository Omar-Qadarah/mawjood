import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

const paths = { customer: '/my-profile?', owner: '/owner?view=owner-profile&', admin: '/admin?section=profile&' };
const pushPath = '**/api/v1/push-subscriptions';
async function openDevice(browser, baseURL, role, mobile, language, theme) {
    const context = await browser.newContext({
        baseURL,
        isMobile: mobile,
        hasTouch: mobile,
        viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        colorScheme: theme,
    });
    await context.route(/^https?:/, (r) =>
        r
            .request()
            .url()
            .startsWith(baseURL + '/')
            ? r.continue()
            : r.abort(),
    );
    await context.grantPermissions([], { origin: baseURL });
    // Replace only the external provider. Permissions, service worker and Laravel session are real.
    await context.addInitScript((id) => {
        const endpoint = 'https://fcm.googleapis.com/fcm/send/' + id;
        const sub = {
            endpoint,
            options: {},
            toJSON: () => ({ endpoint, keys: { auth: 'b'.repeat(22), p256dh: 'B' + 'a'.repeat(86) } }),
            unsubscribe: async () => {
                localStorage.removeItem('test-push');
                return true;
            },
        };
        PushManager.prototype.getSubscription = async () => (localStorage.getItem('test-push') ? sub : null);
        PushManager.prototype.subscribe = async () => {
            localStorage.setItem('test-push', 'yes');
            return sub;
        };
    }, randomUUID());
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const target = role === 'customer' ? '/my-profile' : '/' + role;
    await page.goto(target + '?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL((u) => u.pathname === target);
    await page.locator('.owner-layout,.admin-root,.customer-profile-card').first().waitFor();
    await page.evaluate((settings) => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)), {
        language,
        theme,
    });
    await page.goto(paths[role] + 'lang=' + language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    await expect(page.locator(role === 'customer' ? 'html' : '.admin-root,.owner-layout').first()).toHaveAttribute(
        role === 'customer' ? 'data-customer-theme' : 'data-theme',
        theme,
    );
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    return page;
}

async function checkDevice(page, role, mobile, language, baseURL) {
    const context = page.context();
    const click = (el) => (mobile ? el.tap() : el.click());
    const manifest = role === 'admin' ? '/admin.webmanifest' : '/manifest.webmanifest';
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', manifest);
    const meta = await (await page.request.get(manifest)).json();
    expect(meta.display).toBe('standalone');
    expect(meta.start_url).toBe(role === 'admin' ? '/admin' : '/');
    const panel = async () => {
        if (role === 'customer' && !mobile) await click(page.locator('.reference-account-avatar:visible').first());
        if (role !== 'customer' && mobile) await click(page.locator('.management-dock [data-destination="more"]'));
    };
    const button = page.locator('.mw-app-actions button[aria-pressed]:visible').last();
    await panel();
    const state = async (active) => {
        await expect(button).toBeVisible({ timeout: 10000 });
        await expect(button).toHaveAttribute('aria-pressed', String(active));
        await expect(button).toBeEnabled();
    };
    await state(false);
    await click(button);
    const hint = page.locator('.mw-app-actions small:visible').last();
    await expect(hint).toContainText(/إعدادات المتصفح|browser settings/);
    await context.grantPermissions(['notifications'], { origin: baseURL });
    await page.waitForFunction(() => Notification.permission === 'granted');
    await state(false);
    await page.route(pushPath, (r) => r.abort(), { times: 1 });
    await click(button);
    await expect(hint).toContainText(/تعذّر تغيير|Could not change/);
    await state(false);
    const change = async (method, active) => {
        const response = page.waitForResponse(
            (r) => r.url().endsWith('/push-subscriptions') && r.request().method() === method,
        );
        await click(button);
        expect((await response).status()).toBe(204);
        await state(active);
    };
    await change('PUT', true);
    await page.reload();
    await panel();
    await state(true);
    await change('DELETE', false);
    await change('PUT', true);
    await change('DELETE', false);
    const cached = await page.evaluate(async () => {
        const urls = [];
        for (const key of await caches.keys())
            for (const req of await (await caches.open(key)).keys()) urls.push(new URL(req.url).pathname);
        return urls;
    });
    expect(cached).toContain('/pwa/offline.html');
    expect(cached.filter((p) => !/^\/(pwa|build\/assets)\//.test(p))).toEqual([]);
    const url = page.url();
    try {
        await context.setOffline(true);
        await page.goto(url);
        await expect(page.getByRole('heading')).toHaveText(
            language === 'ar' ? 'أنت غير متصل بالإنترنت' : 'You’re offline',
        );
    } finally {
        await context.setOffline(false);
    }
    await click(page.getByRole('button'));
    await expect(page.locator('.owner-layout,.admin-root,.customer-profile-card').first()).toBeVisible({
        timeout: 12000,
    });
}

async function api(page, path, method = 'GET', data) {
    return page.evaluate(
        async ({ path, method, data }) => {
            const token = document.cookie.split('; ').find((v) => v.startsWith('XSRF-TOKEN='));
            const result = await fetch('/api/v1' + path, {
                method,
                body: JSON.stringify(data),
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(token?.slice(11) ?? ''),
                },
            });
            const body = await result.json();
            if (!result.ok) throw new Error(path + ' ' + result.status + ' ' + body.message);
            return body;
        },
        { path, method, data },
    );
}
async function delivery(page, baseURL, payload, expected) {
    const cdp = await page.context().newCDPSession(page);
    let registration;
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
        for (const r of registrations)
            if (r.scopeURL === baseURL + '/' && !r.isDeleted) registration = r.registrationId;
    });
    await cdp.send('ServiceWorker.enable');
    await expect.poll(() => registration).toBeTruthy();
    const worker = page
        .context()
        .serviceWorkers()
        .find((w) => w.url().startsWith(baseURL + '/sw.js'));
    await worker.evaluate(() => {
        // Capture the native notification boundary before headless Chrome dismisses it.
        self.registration.showNotification = async (title, options) => {
            self.lastAlert = options;
        };
    });
    await cdp.send('ServiceWorker.deliverPushMessage', {
        origin: baseURL,
        registrationId: registration,
        data: JSON.stringify(payload),
    });
    await expect.poll(() => worker.evaluate(() => Boolean(self.lastAlert))).toBe(true);
    const alert = await worker.evaluate(async () => {
        const { data, dir, body } = self.lastAlert;
        let opened, task;
        self.clients.openWindow = async (url) => {
            opened = url;
        };
        self.dispatchEvent(
            Object.assign(new Event('notificationclick'), {
                notification: { data, close() {} },
                waitUntil(p) {
                    task = p;
                },
            }),
        );
        await task;
        return { url: opened, dir, body };
    });
    expect(alert.dir).toBe(payload.language === 'ar' ? 'rtl' : 'ltr');
    expect(alert.url).toBe(baseURL + expected + '&lang=' + payload.language);
    expect(alert.body).toMatch(payload.type ? /مراجعة صيدلية|pharmacy review/ : /الحجوزات|reservation update/);
    await cdp.detach();
    await page.goto(alert.url);
}
async function notices([customer, owner, admin], baseURL, language, mobile) {
    const click = (el) => (mobile ? el.tap() : el.click());
    const item = (await api(owner, '/pharmacy-operations/inventory-items?all_owned=1')).data.find(
        (i) => i.medicine.name_en === 'Demo Paracetamol Tablets',
    );
    const { data: booking } = await api(customer, '/reservations', 'POST', {
        pharmacy_id: item.pharmacy.id,
        idempotency_key: randomUUID(),
        items: [{ inventory_item_id: item.id, quantity: 1 }],
    });
    const id = booking.id;
    const req = await api(owner, '/pharmacies', 'POST', {
        name_ar: 'صيدلية موجود',
        name_en: 'Mawjood Pharmacy',
        license_no: 'P' + randomUUID().slice(0, 8),
        address: 'Existing address',
        city: 'Amman',
        latitude: 31.95,
        longitude: 35.93,
    });
    const rid = req.review_request.id;
    await delivery(admin, baseURL, { type: 'pharmacy-review', language, id: rid }, '/admin?section=requests&id=' + rid);
    await expect(admin.locator('.admin-review-actions .admin-primary')).toBeVisible();
    await delivery(owner, baseURL, { owner: true, language, id }, '/owner?view=reservations&reservation=' + id);
    await expect(owner.locator('.owner-today-detail-heading .owner-today-status')).toHaveAttribute(
        'data-status',
        'pending',
    );
    await delivery(customer, baseURL, { owner: false, language, id }, '/my-reservations?reservation=' + id);
    await expect(customer.locator('.customer-booking-status')).toHaveAttribute('data-status', 'pending');
    await api(customer, '/reservations/' + id + '/cancel', 'POST', { reason: 'ordered_by_mistake' });
    await customer.goto('/my-profile?lang=' + language);
    const bell = customer.locator('.reference-alert-trigger:visible').first();
    await click(bell);
    const list = customer.locator('.reference-notifications');
    const rows = list.locator('.reference-alert-row');
    await expect(rows.first()).toBeVisible();
    await list.locator('.alert-category').selectOption('payments');
    await expect(rows).toHaveCount(0);
    await list.locator('.alert-category').selectOption('bookings');
    await expect(rows.first()).toBeVisible();
    await click(list.locator('.reference-alert-controls [role=group] button').last());
    await expect(rows.first()).toBeVisible();
    await click(list.locator('header button'));
    await expect(rows).toHaveCount(0);
    await click(list.locator('.reference-alert-controls [role=group] button').first());
    await expect(rows.first()).toBeVisible();
    await click(list.locator('.reference-alert-controls > button'));
    await expect(rows).toHaveCount(0);
    await expect(list.locator('.reference-alert-controls > button')).toBeDisabled();
}

const variants =
    process.env.MAWJOOD_PUSH_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((language) => ['light', 'dark'].map((theme) => ({ mobile, language, theme }))),
          )
        : [
              { mobile: true, language: 'ar', theme: 'dark' },
              { mobile: false, language: 'en', theme: 'light' },
          ];
for (const { mobile, language, theme } of variants) {
    test(
        (mobile ? 'phone' : 'desktop') + ' ' + language + ' ' + theme + ' PWA and device alerts',
        async ({ browser, baseURL }) => {
            test.setTimeout(150000);
            const pages = await Promise.all(
                ['customer', 'owner', 'admin'].map((role) =>
                    openDevice(browser, baseURL, role, mobile, language, theme),
                ),
            );
            try {
                for (const [i, role] of ['customer', 'owner', 'admin'].entries())
                    await test.step(role, () => checkDevice(pages[i], role, mobile, language, baseURL));
                await notices(pages, baseURL, language, mobile);
            } finally {
                await Promise.all(pages.map((p) => p.context().close()));
            }
        },
    );
}

test('install prompt, waiting update, previous cache cleanup and shared browser logout', async ({
    browser,
    baseURL,
}) => {
    test.setTimeout(90000);
    const page = await openDevice(browser, baseURL, 'customer', false, 'en', 'light');
    const context = page.context();
    try {
        await context.grantPermissions(['notifications'], { origin: baseURL });
        const account = page.locator('.reference-account-avatar:visible');
        await account.click();
        const menu = page.locator('.reference-account-menu');
        const toggle = menu.locator('button[aria-pressed]');
        await expect(toggle).toBeEnabled();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await expect(toggle).toBeEnabled();
        await page.evaluate(() => {
            const ev = new Event('beforeinstallprompt', { cancelable: true });
            ev.prompt = async () => {
                window.installCount = (window.installCount || 0) + 1;
            };
            window.dispatchEvent(ev);
        });
        const install = menu.getByRole('button', { name: /Install Mawjood/ });
        await install.click();
        await expect(install).toHaveCount(0);
        expect(await page.evaluate(() => window.installCount)).toBe(1);
        await page.evaluate(async () => {
            await caches.open('mawjood-public-obsolete');
            await caches.open('other-app');
            await navigator.serviceWorker.register('/sw.js?v=test-update', { updateViaCache: 'none' });
        });
        const update = menu.getByRole('button', { name: 'Update app' });
        await expect(update).toBeVisible({ timeout: 12000 });
        page.once('dialog', (d) => d.dismiss());
        await update.click();
        await expect(update).toBeVisible();
        page.once('dialog', (d) => d.accept());
        await Promise.all([page.waitForEvent('domcontentloaded'), update.click()]);
        await expect(page.locator('.customer-profile-card').first()).toBeVisible();
        const keys = await page.evaluate(() => caches.keys());
        expect(keys).not.toContain('mawjood-public-obsolete');
        expect(keys).toContain('other-app');
        await account.click();
        await expect(toggle).toHaveAttribute('aria-pressed', 'true');
        await menu.locator('button[type=submit]').click();
        await page.waitForURL((u) => u.pathname !== '/my-profile');
        await page.goto('/owner?lang=en');
        await page.getByLabel('Email address', { exact: true }).fill('playwright-owner@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL((u) => u.pathname === '/owner');
        const status = page.waitForResponse(
            (r) => r.url().endsWith('/push-subscriptions') && r.request().method() === 'POST',
        );
        await page.goto('/owner?view=owner-profile&lang=en');
        expect((await (await status).json()).active).toBe(false);
        const ownerToggle = page.locator('.owner-profile-card .mw-app-actions button[aria-pressed]');
        await expect(ownerToggle).toBeEnabled();
        await ownerToggle.click();
        await expect(ownerToggle).toHaveAttribute('aria-pressed', 'true');
        await expect(ownerToggle).toBeEnabled();
        await ownerToggle.click();
        await expect(ownerToggle).toHaveAttribute('aria-pressed', 'false');
        await expect(ownerToggle).toBeEnabled();
    } finally {
        await context.close();
    }
});
