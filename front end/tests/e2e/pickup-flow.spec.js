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
    process.env.MAWJOOD_PICKUP_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((lang) => ['light', 'dark'].map((theme) => ({ mobile, lang, theme }))),
          )
        : [
              { mobile: true, lang: 'ar', theme: 'dark' },
              { mobile: false, lang: 'en', theme: 'light' },
          ];

for (const { mobile, lang, theme } of variants) {
    const label = (mobile ? 'phone' : 'desktop') + ' ' + lang + ' ' + theme;
    async function withPickup(browser, baseURL, run) {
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
            const button = (page, a, e) => page.getByRole('button', { name: ar ? a : e, exact: true });
            const post = async (p, el, path, code, method = 'POST') => {
                const done = p.waitForResponse(
                    (r) => r.url().endsWith('/api/v1' + path) && r.request().method() === method,
                );
                await click(el);
                const result = await done;
                expect(result.status()).toBe(code);
                return result.json();
            };
            const inv = '/pharmacy-operations/inventory-items';
            const item = (await api(owner, inv + '?all_owned=1')).data.find(
                (i) => i.medicine.name_en === 'Demo Paracetamol Tablets',
            );
            const available = async () => Number((await api(owner, inv + '/' + item.id)).data.available_quantity);
            const initial = await available();
            const customerStatus = user.locator('.customer-booking-status');
            const ownerStatus = owner.locator('.owner-today-detail-heading .owner-today-status');
            const adminStatus = admin.locator('.admin-reservation-details .admin-review-badge').first();
            const details = '/my-reservations?reservation=';
            const manage = '/owner?view=reservations&reservation=';
            const monitor = '/admin?section=reservations&id=';
            const ops = '/pharmacy-operations';
            const reservations = '/reservations';
            const create = async () =>
                (
                    await api(user, reservations, 'POST', {
                        pharmacy_id: item.pharmacy.id,
                        idempotency_key: randomUUID(),
                        items: [{ inventory_item_id: item.id, quantity: 1 }],
                    })
                ).data;
            const go = async (p, path) => {
                await p.goto(path + '&lang=' + lang, { waitUntil: 'domcontentloaded' });
                await expect(p.locator('html')).toHaveAttribute('lang', lang);
                await expect(
                    p.locator(p === user ? 'html' : p === admin ? '.admin-root' : '.owner-layout').first(),
                ).toHaveAttribute(p === user ? 'data-customer-theme' : 'data-theme', theme);
            };
            await run({
                user,
                owner,
                admin,
                visit,
                go,
                button,
                post,
                click,
                ops,
                reservations,
                create,
                available,
                initial,
                details,
                manage,
                monitor,
                callStatus,
                customerStatus,
                ownerStatus,
                adminStatus,
                item,
                inv,
                session,
                lang,
                ar,
            });
        } finally {
            await Promise.all(contexts.map((c) => c.close()));
        }
    }
    test(label + ' pickup, receipt and cancellation across roles', async ({ browser, baseURL }) =>
        withPickup(
            browser,
            baseURL,
            async ({
                user,
                owner,
                admin,
                visit,
                go,
                button,
                post,
                click,
                ops,
                reservations,
                create,
                available,
                initial,
                details,
                manage,
                monitor,
                callStatus,
                customerStatus,
                ownerStatus,
                adminStatus,
                item,
                ar,
            }) => {
                await visit(user, '/reserve?pharmacy=' + item.pharmacy.id + '&listing=' + item.id, true);
                await click(button(user, 'مراجعة المبلغ', 'Review total'));
                const booking = (
                    await post(user, button(user, 'تأكيد الحجز', 'Confirm reservation'), reservations, 201)
                ).data;
                const path = reservations + '/' + booking.id,
                    pickup = path + '/pickup-code',
                    complete = ops + path + '/complete';
                await expect(customerStatus).toHaveAttribute('data-status', 'pending');
                await Promise.all([visit(owner, manage + booking.id), visit(admin, monitor + booking.id)]);
                await expect(adminStatus).toHaveAttribute('data-status', 'pending');
                await expect(ownerStatus).toHaveAttribute('data-status', 'pending');
                expect(await callStatus(user, pickup, 'POST')).toBe(409);
                expect(await callStatus(user, path + '/receipt')).toBe(404);
                expect(await available()).toBe(initial - 1);
                await user.route('**/api/v1' + pickup, (r) => r.abort(), { times: 1 });
                await post(owner, button(owner, 'تأكيد الحجز', 'Confirm reservation'), ops + path, 200, 'PATCH');
                await expect(ownerStatus).toHaveAttribute('data-status', 'confirmed', { timeout: 15000 });
                await expect(customerStatus).toHaveAttribute('data-status', 'confirmed', { timeout: 20000 });
                const codeEl = user.locator('.customer-pickup-code');
                await click(user.locator('.customer-booking-pickup button.customer-booking-button'));
                await expect(codeEl).toHaveText(/^\d{6}$/);
                const code = await codeEl.innerText();
                expect((await api(user, pickup, 'POST')).data.pickup_code).toBe(code);
                await expect(adminStatus).toHaveAttribute('data-status', 'confirmed', { timeout: 20000 });
                const input = owner.locator('.owner-today-code'),
                    submit = owner.locator('form.owner-today-pickup [type=submit]');
                await input.fill('12');
                await click(submit);
                await expect(input).toHaveAttribute('aria-invalid', 'true');
                await input.fill(code === '000000' ? '000001' : '000000');
                await post(owner, submit, complete, 409);
                await expect(
                    owner.getByText(/رمز الاستلام غير صحيح|The pickup code is incorrect/).first(),
                ).toBeVisible();
                await input.fill(ar ? code.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]) : code);
                await expect(input).toHaveValue(code);
                await post(owner, submit, complete, 200);
                await expect(ownerStatus).toHaveAttribute('data-status', 'completed', { timeout: 15000 });
                await expect(user.locator('.customer-booking-status')).toHaveAttribute('data-status', 'completed', {
                    timeout: 20000,
                });
                await expect(adminStatus).toHaveAttribute('data-status', 'completed', { timeout: 20000 });
                await expect(codeEl).toHaveCount(0);
                expect(await callStatus(owner, complete, 'POST', { pickup_code: code })).toBe(409);
                expect(await callStatus(user, pickup, 'POST')).toBe(409);
                expect(await available()).toBe(initial - 1);
                const receipt = path + '/receipt';
                const download = user.waitForEvent('download');
                await click(user.locator('a[href$="/receipt?download=1"]').first());
                const pdf = await download;
                expect(pdf.suggestedFilename()).toBe('Mawjood-receipt-' + booking.code + '.pdf');
                expect(await pdf.failure()).toBeNull();
                const opened = user
                    .context()
                    .waitForEvent('response', {
                        predicate: (r) => r.url().endsWith('/api/v1' + receipt) && r.request().isNavigationRequest(),
                    });
                await click(user.locator('a[href$="/receipt"]').first());
                const view = await opened;
                expect(view.status()).toBe(200);
                expect(view.headers()['content-disposition']).toContain('inline');
                expect(view.headers()['cache-control']).toContain('no-store');
                expect(view.headers()['content-type']).toContain('application/pdf');
                const stream = await pdf.createReadStream();
                const parts = [];
                for await (const part of stream) parts.push(part);
                expect(Buffer.concat(parts).subarray(0, 5).toString()).toBe('%PDF-');
                expect([403, 404]).toContain(await callStatus(admin, receipt));
                expect([403, 404]).toContain(await callStatus(owner, receipt));
                const another = await create();
                const cancelPath = reservations + '/' + another.id;
                await api(owner, ops + cancelPath, 'PATCH', { status: 'confirmed' });
                await Promise.all([
                    go(user, details + another.id),
                    go(admin, monitor + another.id),
                    go(owner, manage + another.id),
                ]);
                await expect(codeEl).toHaveText(/^\d{6}$/);
                const obsolete = await codeEl.innerText();
                const cancel = user.locator('.customer-booking-details .destructive-action');
                await click(cancel);
                const form = user.locator('.customer-cancel-confirmation');
                await click(form.locator('[type=button]'));
                await click(cancel);
                await form.locator('select').selectOption('ordered_by_mistake');
                await user.route('**/api/v1' + cancelPath + '/cancel', (r) => r.abort(), { times: 1 });
                await click(form.locator('[type=submit]'));
                await expect(
                    user.getByText(/تعذّر تأكيد الإلغاء|Could not confirm cancellation/).first(),
                ).toBeVisible();
                await post(user, form.locator('[type=submit]'), cancelPath + '/cancel', 200);
                await expect(customerStatus).toHaveAttribute('data-status', 'cancelled');
                await expect(codeEl).toHaveCount(0);
                await expect(ownerStatus).toHaveAttribute('data-status', 'cancelled', { timeout: 20000 });
                await expect(adminStatus).toHaveAttribute('data-status', 'cancelled', { timeout: 20000 });
                expect(await callStatus(owner, ops + cancelPath + '/complete', 'POST', { pickup_code: obsolete })).toBe(
                    409,
                );
                expect(await available()).toBe(initial - 1);
            },
        ),
    );
    test(label + ' locked pickup, racing requests and repeat reservations', async ({ browser, baseURL }) =>
        withPickup(
            browser,
            baseURL,
            async ({
                user,
                owner,
                admin,
                visit,
                go,
                button,
                post,
                click,
                ops,
                reservations,
                create,
                available,
                initial,
                details,
                manage,
                monitor,
                callStatus,
                item,
                inv,
                session,
            }) => {
                const first = await create(),
                    path = reservations + '/' + first.id;
                await api(owner, ops + path, 'PATCH', { status: 'confirmed' });
                await Promise.all([
                    visit(user, details + first.id, true),
                    visit(owner, manage + first.id),
                    visit(admin, monitor + first.id),
                ]);
                const codeEl = user.locator('.customer-pickup-code');
                await expect(codeEl).toHaveText(/^\d{6}$/);
                const code = await codeEl.innerText();
                for (let i = 0; i < 5; i++)
                    expect(
                        await callStatus(owner, ops + path + '/complete', 'POST', {
                            pickup_code: code === '000000' ? '000001' : '000000',
                        }),
                    ).toBe(409);
                await expect(user.getByText(/تم قفل رمز الاستلام|Pickup code locked after/).first()).toBeVisible({
                    timeout: 20000,
                });
                await expect(codeEl).toHaveCount(0);
                expect(await callStatus(user, path + '/pickup-code', 'POST')).toBe(409);
                expect(await callStatus(owner, ops + path + '/complete', 'POST', { pickup_code: code })).toBe(429);
                expect(await available()).toBe(initial - 1);
                const reason = { reason: 'ordered_by_mistake' };
                await api(user, path + '/cancel', 'POST', reason);
                expect(await available()).toBe(initial);
                const race = await create(),
                    r = reservations + '/' + race.id;
                await api(owner, ops + r, 'PATCH', { status: 'confirmed' });
                const pickup_code = (await api(user, r + '/pickup-code', 'POST')).data.pickup_code;
                const results = await Promise.all([
                    callStatus(user, r + '/cancel', 'POST', reason),
                    callStatus(owner, ops + r + '/complete', 'POST', { pickup_code }),
                ]);
                expect([...results].sort()).toEqual([200, 409]);
                const status = results[0] === 200 ? 'cancelled' : 'completed';
                expect((await api(admin, '/admin' + r)).data.status).toBe(status);
                expect(await available()).toBe(initial - Number(status === 'completed'));
                await go(user, details + race.id);
                const draft = user.locator('.draft-dialog[open]');
                const send = draft.locator('button[type=submit].draft-primary');
                const sync = user.waitForResponse(
                    (r) => r.url().endsWith('/api/v1/account-drafts') && r.request().method() === 'PUT',
                );
                await click(user.locator('.mw-repeat button.mw-draft-action').first());
                const merge = button(user, 'دمج ومراجعة', 'Merge and review');
                await expect(merge.or(draft)).toBeVisible({ timeout: 12000 });
                if (await merge.isVisible()) await click(merge);
                await expect(send).toBeEnabled({ timeout: 12000 });
                expect((await sync).ok()).toBeTruthy();
                const second = await session('customer', '/my-profile');
                await visit(second, new URL(user.url()).pathname + new URL(user.url()).search, true);
                await expect(second.locator('.draft-dialog[open] button[type=submit].draft-primary')).toBeEnabled();
                const price = async (selling_price, is_listed = true) =>
                    api(owner, inv + '/' + item.id, 'PATCH', { selling_price, is_listed });
                await price('3.750');
                await post(user, send, reservations, 409);
                await price('3.750', false);
                await user.reload();
                await expect(draft.locator('.draft-unavailable')).toBeVisible();
                await expect(send).toBeDisabled();
                await price(item.selling_price);
            },
        ),
    );
}
