import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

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

const variants =
    process.env.MAWJOOD_SAVED_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((lang) => ['light', 'dark'].map((theme) => ({ mobile, lang, theme }))),
          )
        : [
              { mobile: true, lang: 'ar', theme: 'dark' },
              { mobile: false, lang: 'en', theme: 'light' },
          ];

for (const { mobile, lang, theme } of variants) {
    test(
        (mobile ? 'phone' : 'desktop') + ' ' + lang + ' ' + theme + ' favorites, saved addresses and verified reviews',
        async ({ browser, baseURL }) => {
            test.setTimeout(180000);
            const contexts = [];
            async function session(role, target) {
                const context = await browser.newContext({
                    baseURL,
                    serviceWorkers: 'block',
                    isMobile: mobile,
                    hasTouch: mobile,
                    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
                });
                contexts.push(context);
                await context.route('**/*', (r) =>
                    r
                        .request()
                        .url()
                        .startsWith(baseURL + '/')
                        ? r.continue()
                        : r.abort(),
                );
                const page = await context.newPage();
                page.setDefaultTimeout(12000);
                await page.goto(target + '?lang=en');
                await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
                await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
                await page.getByRole('button', { name: 'Sign in', exact: true }).click();
                await page.waitForURL((u) => u.pathname === target);
                return page;
            }
            const click = (el) => (mobile ? el.tap() : el.click());
            async function visit(p, path, customer = false) {
                await p.locator('.owner-layout,.admin-root,.customer-profile-card,.pharmacy-profile').first().waitFor();
                await p.evaluate(
                    (settings) => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)),
                    { language: lang, theme },
                );
                const url = new URL(path, baseURL);
                url.searchParams.set('lang', lang);
                await p.goto(url.href, { waitUntil: 'domcontentloaded' });
                await expect(p.locator('html')).toHaveAttribute('lang', lang);
                await expect(p.locator(customer ? 'html' : '.owner-layout,.admin-root').first()).toHaveAttribute(
                    customer ? 'data-customer-theme' : 'data-theme',
                    theme,
                );
            }
            try {
                const [second, owner, user] = await Promise.all([
                    session('customer', '/my-profile'),
                    session('owner', '/owner'),
                    session('customer', '/my-profile'),
                ]);
                const key = randomUUID().slice(0, 8);
                const callStatus = async (p, path, method = 'GET', data) =>
                    p.evaluate(
                        async ({ path, method, data }) => {
                            const token = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
                            return (
                                await fetch('/api/v1' + path, {
                                    method,
                                    headers: {
                                        Accept: 'application/json',
                                        'Content-Type': 'application/json',
                                        'X-XSRF-TOKEN': decodeURIComponent(token.slice(11)),
                                    },
                                    body: JSON.stringify(data),
                                })
                            ).status;
                        },
                        { path, method, data },
                    );

                const ar = lang === 'ar';
                const t = (a, b) => (ar ? a : b);
                const go = async (p, path) => {
                    await p.goto(path + (path.includes('?') ? '&' : '?') + 'lang=' + lang, {
                        waitUntil: 'domcontentloaded',
                    });
                    await expect(p.locator('html')).toHaveAttribute('data-customer-theme', theme);
                    await expect(p.locator('html')).toHaveAttribute('lang', lang);
                };
                const response = async (el, path, method, code) => {
                    const done = user.waitForResponse(
                        (r) => r.url().endsWith('/api/v1' + path) && r.request().method() === method,
                    );
                    await click(el);
                    expect((await done).status()).toBe(code);
                };
                await Promise.all([
                    visit(user, '/my-profile', true),
                    visit(second, '/favorites', true),
                    visit(owner, '/owner?view=inventory'),
                ]);
                const addr = '/customer/address',
                    fav = '/favorites';
                expect(await callStatus(owner, fav)).toBe(403);
                expect(await callStatus(owner, addr)).toBe(403);
                const open = user.locator('.customer-profile-address');
                const dlg = user.locator('.medicine-address-dialog[open]');
                const input = (k) => dlg.locator('[name="' + k + '"]');
                const button = (txt) => user.getByRole('button', { name: txt, exact: true });
                const save = dlg.locator('form button.primary');
                const menu = () => click(button(t('خيارات الموقع', 'Location options')));
                const edit = async () => {
                    await menu();
                    await click(button(t('تغيير الموقع', 'Change location')));
                    await expect(input('city')).toBeVisible();
                };
                const remove = async () => {
                    await menu();
                    await click(button(t('إزالة الموقع', 'Remove location')));
                    await expect(dlg.locator('.danger')).toBeVisible();
                };
                await click(button(t('إضافة موقع', 'Add location')));
                await input('city').fill('Amman');
                await input('street').fill('Demo Street');
                await input('building').fill('12');
                await click(save);
                await expect(
                    user.getByText(/حدّد موقعك على الخريطة|Select your location on the map/).first(),
                ).toBeVisible();
                const device = button(t('استخدم موقع الجهاز', 'Use device location'));
                await click(device);
                await expect(
                    user.getByText(/تعذّر استخدام موقع الجهاز|Device location is unavailable/).first(),
                ).toBeVisible();
                await click(dlg.locator('.location-actions button'));
                await expect(save).toBeEnabled();
                await user.route('**/api/v1/customer/address', (r) => r.abort(), { times: 1 });
                await click(save);
                await expect(user.getByText(/تعذّر الاتصال|Connection failed/).first()).toBeVisible();
                await expect(input('building')).toHaveValue('12');
                await response(save, addr, 'PATCH', 200);
                await expect(open.locator('address')).toContainText('Demo Street');
                const saved = (await api(second, addr)).data;
                expect(saved.building).toBe('12');
                await edit();
                await input('building').fill('15');
                await api(second, addr, 'PATCH', { ...saved, building: '18' });
                await response(save, addr, 'PATCH', 409);
                await expect(user.getByText(/تغيّر العنوان|The address changed/).first()).toBeVisible();
                await click(dlg.locator('.medicine-filter-heading button'));
                await edit();
                await expect(input('building')).toHaveValue('18');
                await user.context().grantPermissions(['geolocation']);
                await user.context().setGeolocation({ latitude: 51, longitude: 1 });
                await click(device);
                await expect(user.getByText(/تعذّر استخدام موقع الجهاز|Device location is unavailable/).first()).toBeVisible();
                // Retry immediately, while Chrome can still reuse the rejected coordinates.
                await user.context().setGeolocation({ latitude: 31.95, longitude: 35.91 });
                await click(device);
                await expect(save).toBeEnabled();
                await input('building').fill('20');
                await response(save, addr, 'PATCH', 200);
                expect((await api(second, addr)).data.latitude).toBeCloseTo(31.95, 4);
                await remove();
                await click(button(t('الاحتفاظ بالعنوان', 'Keep address')));
                await expect(open.locator('address')).toContainText('20');
                await remove();
                await response(dlg.locator('.danger'), addr, 'DELETE', 200);
                await expect(button(t('إضافة موقع', 'Add location'))).toBeVisible();
                expect((await api(second, addr)).data).toBeNull();
                const heart = user.locator('.mw-heart').first();
                await go(user, '/medicine-directory');
                await user.route('**/api/v1/favorites', (r) =>
                    r.request().method() === 'PUT' ? r.abort() : r.fallback(),
                );
                await click(heart);
                await expect(user.getByText(/تعذّر حفظ المفضلة|Could not save favorites/).first()).toBeVisible();
                await expect(heart).toHaveAttribute('aria-pressed', 'false');
                await user.unroute('**/api/v1/favorites');
                await response(heart, fav, 'PUT', 204);
                await expect(heart).toHaveAttribute('aria-pressed', 'true');
                await go(user, '/pharmacy-directory');
                await response(heart, fav, 'PUT', 204);
                await expect(heart).toHaveAttribute('aria-pressed', 'true');
                await second.bringToFront();
                await second.reload();
                const cards = (p) => p.locator('.mw-favorite-card');
                await expect(cards(second)).toHaveCount(1);
                await click(second.locator('.mw-favorites-toggle button').last());
                await expect(cards(second).locator('[data-kind=pharmacy]')).toHaveCount(1);
                await click(cards(second).locator('.mw-heart'));
                await expect(cards(second)).toHaveCount(0);
                await user.bringToFront();
                await go(user, fav);
                await expect(cards(user).locator('[data-kind=medicine]')).toHaveCount(1);
                await response(cards(user).locator('.mw-heart'), fav, 'PUT', 204);
                await expect(cards(user)).toHaveCount(0);
                expect(await api(second, fav)).toEqual([]);
                const item = (await api(owner, '/pharmacy-operations/inventory-items?all_owned=1')).data.find(
                    (i) => i.medicine.name_en === 'Demo Paracetamol Tablets',
                );
                const booking = (
                    await api(user, '/reservations', 'POST', {
                        pharmacy_id: item.pharmacy.id,
                        idempotency_key: randomUUID(),
                        items: [{ inventory_item_id: item.id, quantity: 1 }],
                    })
                ).data;
                const path = '/reservations/' + booking.id,
                    manage = '/pharmacy-operations' + path,
                    rate = path + '/rating';
                expect(await callStatus(user, rate, 'POST', { score: 5 })).toBe(409);
                await api(owner, manage, 'PATCH', { status: 'confirmed' });
                const pickup = (await api(user, path + '/pickup-code', 'POST')).data.pickup_code;
                await api(owner, manage + '/complete', 'POST', { pickup_code: pickup });
                await go(user, '/my-reservations?reservation=' + booking.id);
                const rating = user.locator('form.reservation-pharmacy-rating');
                const send = rating.locator('button[type=submit]');
                await expect(send).toBeDisabled();
                await click(rating.locator('.reservation-pharmacy-score-options label').nth(3));
                const comment = t('استلام سريع ', 'Quick pickup ') + key;
                await rating.locator('textarea').fill(comment);
                await user.route('**/api/v1/reservations/*/rating', (r) => r.abort(), { times: 1 });
                await click(send);
                await expect(user.getByText(/تعذّر حفظ التقييم|Could not save your rating/).first()).toBeVisible();
                await expect(rating.locator('textarea')).toHaveValue(comment);
                await response(send, rate, 'POST', 200);
                await expect(user.locator('.reservation-pharmacy-saved-comment')).toHaveText(comment);
                const repeat = await api(second, rate, 'POST', { score: 1, comment: 'duplicate' });
                expect(repeat.data.pharmacy_score).toBe(4);
                expect(repeat.data.pharmacy_review_comment).toBe(comment);
                await go(user, '/pharmacies/' + item.pharmacy.id);
                await expect(user.getByText(comment, { exact: true })).toHaveCount(1);
            } finally {
                await Promise.all(contexts.map((c) => c.close()));
            }
        },
    );
}
test('guest undo, tab synchronization and private account favorites', async ({ page, context, baseURL }) => {
    test.setTimeout(90000);
    await context.route('**/*', (r) =>
        r
            .request()
            .url()
            .startsWith(baseURL + '/')
            ? r.continue()
            : r.abort(),
    );
    const other = await context.newPage();
    const card = (p) => p.locator('.mw-favorite-card');
    const heart = (p) => p.locator('.mw-heart').first();
    await other.goto('/favorites?lang=en');
    await page.goto('/medicine-directory?lang=en');
    await heart(page).click();
    await expect(card(other)).toHaveCount(1);
    await heart(other).click();
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'false');
    await other.locator('button.mw-toast-review').click();
    await expect(heart(page)).toHaveAttribute('aria-pressed', 'true');
    await other.close();
    await page.goto('/my-profile?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-customer@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL((u) => u.pathname === '/my-profile');
    await page.goto('/favorites?lang=en');
    await expect(page.locator('.mw-favorites-toggle')).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    const tab = await context.newPage();
    await tab.goto('/pharmacy-directory?lang=en');
    await heart(tab).click();
    await expect(card(page)).toHaveCount(1);
    await context.setOffline(true);
    await heart(page).click();
    await expect(page.getByText('Could not save favorites.')).toBeVisible();
    await expect(card(page)).toHaveCount(1);
    await context.setOffline(false);
    await expect(heart(tab)).toHaveAttribute('aria-pressed', 'true');
    await heart(tab).click();
    await expect(card(page)).toHaveCount(0);
    await tab.close();
});
