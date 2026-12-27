import { demoListing } from './demoListing.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

const password = 'Playwright-test1!';
const base = '/admin/customers';
async function api(page, path, method = 'GET', body, status = 200) {
    const response = await page.evaluate(
        async ({ path, method, body }) => {
            const csrf = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
            const r = await fetch('/api/v1' + path, {
                method,
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                    'X-XSRF-TOKEN': decodeURIComponent(csrf?.slice(11) ?? ''),
                },
                body: JSON.stringify(body),
            });
            return { status: r.status, body: await r.json().catch(() => null) };
        },
        { path, method, body },
    );
    expect(response.status, path).toBe(status);
    return response.body;
}

const variants =
    process.env.MAWJOOD_PRIVACY_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((language) => ['light', 'dark'].map((theme) => ({ mobile, language, theme }))),
          )
        : [
              { mobile: true, language: 'ar', theme: 'dark' },
              { mobile: false, language: 'en', theme: 'light' },
          ];
for (const { mobile, language, theme } of variants) {
    test(
        (mobile ? 'phone' : 'desktop') + ' ' + language + ' ' + theme + ' customer privacy and account lifecycle',
        async ({ browser, baseURL }) => {
            test.setTimeout(150000);
            const contexts = [];
            const click = (el) => (mobile ? el.tap() : el.click());
            const settings = '/my-profile?section=settings&lang=' + language;
            const directory = '/admin?section=customers&lang=' + language;
            async function login(email, admin = false) {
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
                const target = admin ? '/admin' : '/my-profile';
                await page.goto(target + '?lang=en');
                await page.getByLabel('Email address', { exact: true }).fill(email);
                await page.getByLabel('Password', { exact: true }).fill(password);
                await page.getByRole('button', { name: 'Sign in', exact: true }).click();
                await page.waitForURL((u) => u.pathname === target);
                await page.locator('.admin-root,.customer-profile-card').first().waitFor();
                await page.evaluate((v) => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(v)), {
                    language,
                    theme,
                });
                await page.goto(admin ? directory : settings);
                await expect(page.locator('html')).toHaveAttribute('lang', language);
                await expect(page.locator(admin ? '.admin-root' : 'html').first()).toHaveAttribute(
                    admin ? 'data-theme' : 'data-customer-theme',
                    theme,
                );
                return page;
            }
            const submit = async (page, button, path, method, status) => {
                const done = page.waitForResponse(
                    (r) => r.url().endsWith('/api/v1' + path) && r.request().method() === method,
                );
                await click(button);
                const response = await done;
                expect(response.status()).toBe(status);
                return response.json().catch(() => null);
            };
            try {
                const admin = await login('playwright-admin@example.test', true);
                const email = 'privacy-' + randomUUID() + '@example.test';
                const editor = admin.locator('.admin-customer-editor');
                const save = editor.locator('button[type=submit]');
                await click(admin.locator('.admin-customer-add'));
                await editor.locator('[name=name]').fill('Privacy Test');
                await editor.locator('[name=email]').fill('playwright-customer@example.test');
                await editor.locator('[name=password]').fill(password);
                await submit(admin, save, base, 'POST', 422);
                await expect(editor.locator('[name=email]')).toHaveAttribute('aria-invalid', 'true');
                await editor.locator('[name=email]').fill(email);
                const { data: customer } = await submit(admin, save, base, 'POST', 201);
                const path = base + '/' + customer.id;
                const detail = admin.locator('.admin-customer-details');
                await expect(detail).toContainText('Privacy Test');
                async function edit(active, name) {
                    await click(detail.locator('.admin-customer-details-actions button'));
                    if (name) await editor.locator('[name=name]').fill(name);
                    await editor.locator('[name=is_active]').selectOption(active ? '1' : '0');
                    await submit(admin, save, path, 'PATCH', 200);
                    await expect(detail.locator('.admin-review-badge').first()).toHaveAttribute(
                        'data-status',
                        active ? 'active' : 'inactive',
                    );
                }
                const user = await login(email);
                await api(user, path, 'GET', undefined, 403);
                await api(user, path + '/anonymize', 'POST', {}, 403);
                const idle = await browser.newContext({ baseURL, storageState: await user.context().storageState() });
                contexts.push(idle);
                const authStatus = async () =>
                    (
                        await idle.request.get('/api/v1/auth/me', {
                            headers: { Origin: baseURL, Accept: 'application/json' },
                        })
                    ).status();
                expect(await authStatus()).toBe(200);
                await user.close();
                await edit(false, 'Privacy Updated');
                await expect(detail).toContainText('Privacy Updated');
                await edit(true);
                expect(await authStatus()).toBe(401);
                const fresh = await login(email);
                const remove = fresh.locator('.customer-profile-danger');
                await click(remove);
                const form = fresh.locator('.customer-account-form:has(.danger)');
                await click(form.locator('button[type=button]'));
                await click(remove);
                const submitDelete = async (value, status) => {
                    await form.locator('[name=current_password]').fill(value);
                    await submit(fresh, form.locator('button.danger'), '/customer/profile', 'DELETE', status);
                };
                await submitDelete('Wrong-password1!', 422);
                const { pharmacy, listing } = await demoListing(fresh);
                const booking = (
                    await api(
                        fresh,
                        '/reservations',
                        'POST',
                        {
                            pharmacy_id: pharmacy,
                            idempotency_key: randomUUID(),
                            items: [{ inventory_item_id: listing, quantity: 1 }],
                        },
                        201,
                    )
                ).data;
                await submitDelete(password, 409);
                await expect(form.locator('button.danger')).toBeEnabled();
                await api(admin, path, 'DELETE', undefined, 409);
                await api(fresh, '/reservations/' + booking.id + '/cancel', 'POST', { reason: 'ordered_by_mistake' });
                await fresh.evaluate((id) => {
                    localStorage.setItem('mawjood.reservation-drafts.' + id + '.direct.99', '{}');
                    localStorage.setItem('mawjood.reservation-drafts.' + id + '2', 'keep');
                    sessionStorage.setItem('mawjood.viewed.' + id, '[]');
                }, customer.id);
                await fresh.route('**/api/v1/customer/profile', (r) => r.abort(), { times: 1 });
                await click(form.locator('button.danger'));
                await expect(
                    fresh.getByText(/تعذّر تأكيد العملية|Could not confirm|could not be confirmed/i).first(),
                ).toBeVisible();
                expect(await fresh.evaluate((id) => sessionStorage.getItem('mawjood.viewed.' + id), customer.id)).toBe(
                    '[]',
                );
                await submitDelete(password, 204);
                await fresh.waitForURL((u) => u.pathname === '/');
                expect(
                    await fresh.evaluate(
                        (id) => [
                            localStorage.getItem('mawjood.reservation-drafts.' + id + '.direct.99'),
                            localStorage.getItem('mawjood.reservation-drafts.' + id + '2'),
                            sessionStorage.getItem('mawjood.viewed.' + id),
                        ],
                        customer.id,
                    ),
                ).toEqual([null, 'keep', null]);
                expect((await api(admin, path)).reservations.data[0].status).toBe('cancelled');
                await admin.reload();
                await expect(detail.locator('.admin-review-badge').first()).toHaveAttribute(
                    'data-status',
                    'anonymized',
                );
                await expect(detail).not.toContainText(email);
                await expect(detail.locator('.admin-customer-details-actions button')).toHaveCount(0);
                await api(admin, path, 'PATCH', { is_active: true }, 409);
                await api(admin, path, 'DELETE', undefined, 409);
                const create = async () =>
                    (
                        await api(
                            admin,
                            base,
                            'POST',
                            { name: 'Privacy Extra', email: randomUUID() + '@example.test', password },
                            201,
                        )
                    ).data;
                const another = base + '/' + (await create()).id;
                await api(admin, another, 'DELETE', undefined, 204);
                await api(admin, another, 'GET', undefined, 404);
                const anon = base + '/' + (await create()).id;
                for (let i = 0; i < 2; i++)
                    expect((await api(admin, anon + '/anonymize', 'POST', {})).data.email).toBeNull();
            } finally {
                await Promise.all(contexts.map((c) => c.close()));
            }
        },
    );
}
