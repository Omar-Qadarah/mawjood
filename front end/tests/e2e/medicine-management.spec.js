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
    process.env.MAWJOOD_CATALOG_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((lang) => ['light', 'dark'].map((theme) => ({ mobile, lang, theme }))),
          )
        : [
              { mobile: true, lang: 'ar', theme: 'dark' },
              { mobile: false, lang: 'en', theme: 'light' },
          ];

for (const { mobile, lang, theme } of variants) {
    test(
        (mobile ? 'phone' : 'desktop') + ' ' + lang + ' ' + theme + ' medicine catalog and stock',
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
                const [admin, owner, user] = await Promise.all([
                    session('admin', '/admin'),
                    session('owner', '/owner'),
                    session('customer', '/my-profile'),
                ]);
                const key = randomUUID().slice(0, 8);
                const name = 'Testpack ' + key;
                const listing = '/admin?section=medicines';
                const endpoint = '/admin/medicines';
                const active = '/admin/active-ingredients';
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
                const field = (scope, key) => scope.locator('[name="' + key + '"]');
                const editor = admin.locator('.admin-medicine-editor[open]');
                const save = editor.locator('button[type=submit]');
                async function submit(page, button, path, code) {
                    const response = page.waitForResponse(
                        (r) => r.url().endsWith('/api/v1' + path) && ['POST', 'PATCH'].includes(r.request().method()),
                    );
                    await click(button);
                    const result = await response;
                    expect(result.status()).toBe(code);
                    return result.json();
                }
                await Promise.all([
                    visit(admin, listing),
                    visit(owner, '/owner?view=inventory'),
                    visit(user, '/medicine-directory', true),
                ]);
                const ingredient = (await api(admin, active, 'POST', { name_en: 'Alpha ' + key })).data;
                await click(admin.locator('.admin-medicine-add'));
                for (const [k, v] of Object.entries({
                    name_en: name,
                    generic_name_en: 'Alpha',
                    manufacturer_name: 'Demo',
                    route: 'oral',
                    pack_size: '10',
                    pack_unit: 'tablet',
                    dispensing_class: 'otc',
                    official_price: '3.125',
                }))
                    await field(editor, k).fill(v);
                await field(editor, 'dosage_form').selectOption('tablet');
                await editor.locator('.admin-medicine-component input[type=search]').fill(key);
                await field(editor, 'ingredients.0.active_ingredient_id').selectOption(String(ingredient.id));
                await field(editor, 'ingredients.0.strength_value').fill('25');
                await field(editor, 'ingredients.0.strength_unit').fill('mg');
                await field(editor, 'pack_size').fill('0');
                await click(save);
                expect(await field(editor, 'pack_size').evaluate((el) => el.validity.valid)).toBe(false);
                await field(editor, 'pack_size').fill('10');
                const { data: created } = await submit(admin, save, endpoint, 201);
                const path = endpoint + '/' + created.id;
                expect(created.strength_text).toBe('25 mg');
                expect(await callStatus(admin, active + '/' + ingredient.id, 'DELETE')).toBe(409);
                const edit = admin.locator('.admin-medicine-details-actions button');
                await click(edit);
                await field(editor, 'ingredients.0.strength_value').fill('25.125');
                await submit(admin, save, path, 200);
                await expect(editor).toHaveCount(0);
                const hero = user.locator('header:has(.directory-hero-search)');
                await hero.locator('input[type=search]').fill(name);
                await click(hero.locator('button[type=submit]'));
                await expect(user.locator('.directory-grid')).toContainText(lang === 'ar' ? '٢٥٫١٢٥' : '25.125');
                const add = mobile
                    ? owner.getByRole('button', { name: lang === 'ar' ? 'إضافة دواء' : 'Add medicine', exact: true })
                    : owner.locator('.owner-stock-add');
                await click(add);
                const stock = owner.locator('dialog.owner-stock-dialog[open]');
                await stock.locator('select').first().selectOption({ index: 1 });
                await stock.getByRole('searchbox').fill(name);
                await field(stock, 'medicine').selectOption(String(created.id));
                for (const [k, v] of Object.entries({
                    price: '2.125',
                    code: 'QA-' + key,
                    quantity: '4',
                    cost: '1.100',
                }))
                    await field(stock, k).fill(v);
                await click(stock.locator('.owner-stock-expiry button.owner-reservation-date-trigger'));
                const calendar = owner.locator('.owner-reservation-date[open]');
                await click(calendar.locator('.owner-reservation-calendar-nav button').last());
                await click(calendar.locator('[data-date]').nth(14));
                await field(stock, 'quantity').fill('0');
                await click(stock.locator('[type=submit]'));
                expect(await field(stock, 'quantity').evaluate((el) => el.validity.valid)).toBe(false);
                await field(stock, 'quantity').fill('4');
                const inventory = '/pharmacy-operations/inventory-items';
                const item = (await submit(owner, stock.locator('[type=submit]'), inventory, 201)).data;
                expect(item.selling_price).toBe('2.125');
                const listingPath = inventory + '/' + item.id;
                const priceButton = owner.getByRole('button', {
                    name: lang === 'ar' ? 'تعديل سعر العبوة' : 'Edit package price',
                    exact: true,
                });
                await click(priceButton);
                await field(stock, 'price').fill('2.250');
                await submit(owner, stock.locator('[type=submit]'), listingPath, 200);
                await expect(stock).toHaveCount(0);
                await click(priceButton);
                await field(stock, 'price').fill('2.350');
                await api(owner, listingPath, 'PATCH', { selling_price: '2.250', is_listed: false });
                await submit(owner, stock.locator('[type=submit]'), listingPath, 409);
                await expect(
                    owner.getByText(/تغيّر السعر أو حالة العرض|Price or availability changed/).first(),
                ).toBeVisible();
                const latest = (await api(owner, listingPath)).data;
                expect(latest.is_listed).toBe(false);
                expect(latest.selling_price).toBe('2.250');
                expect(await callStatus(admin, path, 'DELETE')).toBe(409);
                expect(await callStatus(user, path, 'PATCH', { name_en: 'Unauthorized' })).toBe(403);
                expect(await callStatus(owner, path, 'PATCH', { name_en: 'Unauthorized' })).toBe(403);
                await visit(admin, listing + '&id=' + created.id);
                await click(edit);
                await api(admin, path, 'PATCH', { official_price: '4.500' });
                await field(editor, 'manufacturer_name').fill('Second window');
                await submit(admin, save, path, 409);
                await expect(admin.getByText(/عدّل شخص آخر|This medicine has changed/).first()).toBeVisible();
                expect((await api(admin, path)).data.official_price).toBe('4.500');
            } finally {
                await Promise.all(contexts.map((c) => c.close()));
            }
        },
    );
}
