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
    process.env.MAWJOOD_REVIEW_MATRIX === '1'
        ? [true, false].flatMap((mobile) =>
              ['ar', 'en'].flatMap((lang) => ['light', 'dark'].map((theme) => ({ mobile, lang, theme }))),
          )
        : [
              { mobile: true, lang: 'ar', theme: 'dark' },
              { mobile: false, lang: 'en', theme: 'light' },
          ];

for (const { mobile, lang, theme } of variants) {
    test(
        (mobile ? 'phone' : 'desktop') + ' ' + lang + ' ' + theme + ' pharmacy review and publication',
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
                // Submit through the owner form. The directory already contains another owned pharmacy.
                await visit(owner, '/owner?view=my-pharmacies');
                await click(owner.locator('.managed-search-row .today-primary'));
                const editor = owner.locator('.managed-editor');
                for (const [field, value] of Object.entries({
                    name_ar: 'صيدلية موجود',
                    name_en: 'Mawjood Pharmacy',
                    license_no: 'QA-' + key,
                    address: 'Existing address',
                    latitude: '31.95',
                    longitude: '35.93',
                }))
                    await editor.locator('[name=' + field + ']').fill(value);
                await editor.locator('[name=governorate]').selectOption('Amman');
                await editor.locator('[name=city]').selectOption('Amman');
                const registration = owner.waitForResponse(
                    (r) => r.url().endsWith('/api/v1/pharmacies') && r.request().method() === 'POST',
                );
                await click(editor.locator('button[type=submit]'));
                const response = await registration;
                expect(response.status()).toBe(201);
                const reg = await response.json();
                const id = reg.data.id;
                await expect(owner.locator('.managed-status-bar .today-outline')).toBeVisible();
                const profile = '/pharmacies/' + id;
                const manage = '/owner?view=my-pharmacies&pharmacy=' + id;
                const edit = owner.locator('.managed-status-bar .today-primary');
                const publicInfo = user.locator('.pharmacy-profile');
                const decide = async (rid, action = 'approve') => {
                    await visit(admin, '/admin?section=requests&id=' + rid);
                    await click(
                        admin.locator(
                            '.admin-review-actions ' + (action === 'reject' ? '.destructive-action' : '.admin-primary'),
                        ),
                    );
                    const modal = admin.locator('.admin-review-confirmation[open]');
                    if (action === 'reject') {
                        await modal.locator('textarea').fill('   ');
                        await click(modal.locator('[type=submit]'));
                        await expect(modal.locator('textarea')).toHaveAttribute('aria-invalid', 'true');
                        await modal.locator('textarea').fill('Correct address');
                    }
                    const result = admin.waitForResponse((r) =>
                        r.url().endsWith('/review-requests/' + rid + '/' + action),
                    );
                    await click(modal.locator('[type=submit]'));
                    expect((await result).status()).toBe(200);
                    await expect(modal).toHaveCount(0);
                };
                async function submit(button) {
                    const result = owner.waitForResponse(
                        (r) =>
                            ['PATCH', 'POST'].includes(r.request().method()) &&
                            r.url().includes('/pharmacy-operations/'),
                    );
                    await click(button);
                    const response = await result;
                    const body = await response.json();
                    expect(response.status(), JSON.stringify(body.errors || body.message)).toBe(201);
                    return body.data.id;
                }
                await decide(reg.review_request.id);
                await Promise.all([visit(owner, manage), visit(user, profile, true)]);
                await expect(publicInfo).toContainText('Existing address');
                // Switching away must discard unsaved edits without changing another pharmacy.
                await click(edit);
                await editor.locator('[name=address]').fill('Unsaved ' + key);
                await click(editor.locator('[data-portal-close]'));
                await visit(owner, '/owner?view=my-pharmacies');
                const other = owner.locator('[data-pharmacy-row]:not([data-pharmacy-row="' + id + '"])').first();
                await click(other);
                await expect(owner.locator('.managed-status-bar')).toBeVisible();
                await expect(owner.locator('.managed-page')).not.toContainText('Unsaved ' + key);
                await visit(owner, manage);
                await click(edit);
                await expect(editor.locator('[name=address]')).toHaveValue('Existing address');
                await editor.locator('[name=address]').fill('Address ' + key);
                await click(editor.locator('.weekly-hours [role=switch]').first());
                const save = editor.locator('[type=submit]');
                const image = await editor.locator('[name=address]').screenshot();
                const upload = editor.locator('input[type=file]').last();
                await upload.setInputFiles({
                    name: 'invalid.png',
                    mimeType: 'image/png',
                    buffer: Buffer.from('invalid image'),
                });
                await expect(owner.getByText(/تعذّر فتح الصورة|image could not be opened/).first()).toBeVisible();
                await upload.setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: image });
                await expect(editor.locator('img.managed-photo-cover')).toBeVisible();
                const first = await submit(save);
                await user.reload();
                await expect(publicInfo).toContainText('Existing address');
                await expect(publicInfo).not.toContainText(key);
                await expect(owner.locator('.managed-status-bar .today-outline')).toBeVisible();
                // A stale second administrator must not overwrite the first decision.
                const peer = await session('admin', '/admin');
                await visit(peer, '/admin?section=requests&id=' + first);
                await click(peer.locator('.admin-review-actions .admin-primary'));
                await decide(first, 'reject');
                const conflict = peer.waitForResponse((r) =>
                    r.url().endsWith('/review-requests/' + first + '/approve'),
                );
                await click(peer.locator('.admin-review-confirmation[open] [type=submit]'));
                expect((await conflict).status()).toBe(409);
                await expect(peer.locator('.admin-review-actions')).toContainText('Correct address');
                const history = await api(admin, '/admin/activity-log?search=Review%20Request%20%23' + first);
                expect(history.data.map((row) => row.action)).toEqual(['review_request.rejected']);
                // The administrator updated a field outside the rejected proposal.
                await api(admin, '/admin/pharmacies/' + id, 'PATCH', { phone: '0792223456' });
                await owner.reload();
                await expect(owner.locator('.managed-page')).toContainText('Correct address');
                await click(edit);
                await expect(editor.locator('[name=address]')).toHaveValue('Address ' + key);
                await expect(editor.locator('[name=phone]')).toHaveValue(/792223456$/);
                await editor.locator('[name=address]').fill('Revised ' + key);
                await expect(editor.locator('.weekly-hours [role=switch]').first()).toHaveAttribute(
                    'aria-checked',
                    'true',
                );
                const revised = await submit(save);
                await decide(revised);
                await user.reload();
                await expect
                    .poll(() =>
                        user
                            .locator('.pharmacy-profile-cover img')
                            .evaluateAll((images) => images[0]?.naturalWidth || 0),
                    )
                    .toBeGreaterThan(0);
                await expect(publicInfo).toContainText('Revised ' + key);
                await expect(publicInfo).toContainText(lang === 'ar' ? 'على مدار الساعة' : 'Open 24 hours');
                await owner.reload();
                await click(owner.locator('.managed-insurance-heading button'));
                // An approved insurer is public on the profile only after the link is approved.
                const insurer = 'Health ' + key;
                const suggestion = owner.locator('.managed-insurance-suggestion');
                await suggestion.locator('input').fill('   ');
                await click(suggestion.locator('button'));
                await expect(
                    owner
                        .getByText(lang === 'ar' ? 'أدخل اسم شركة التأمين.' : 'Enter the insurance company name.', {
                            exact: true,
                        })
                        .first(),
                ).toBeVisible();
                await suggestion.locator('input').fill(insurer);
                await owner.route('**/insurance-company-suggestions', (r) => r.abort(), { times: 1 });
                await click(suggestion.locator('button'));
                await expect(
                    owner.getByText(/تعذّر التأكد من إرسال الاقتراح|Could not confirm submission/).first(),
                ).toBeVisible();
                await expect(suggestion.locator('input')).toHaveValue(insurer);
                const company = await submit(suggestion.locator('button'));
                await expect(suggestion).toHaveCount(0);
                await click(owner.locator('.managed-insurance-heading button'));
                await suggestion.locator('input').fill(insurer);
                const duplicate = owner.waitForResponse((r) => r.url().endsWith('/insurance-company-suggestions'));
                await click(suggestion.locator('button'));
                expect((await duplicate).status()).toBe(409);
                await decide(company);
                await user.reload();
                await expect(publicInfo).not.toContainText(insurer);
                for (const add of [true, false]) {
                    await owner.reload();
                    await click(edit);
                    await editor.locator('.insurer-picker input[type=search]').fill(insurer);
                    const checkbox = editor.locator('.insurer-picker input[type=checkbox]');
                    await click(checkbox);
                    if (!add) await click(editor.locator('.managed-remove'));
                    await expect(checkbox).toBeChecked({ checked: add });
                    const update = await submit(save);
                    await user.reload();
                    if (add) await expect(publicInfo).not.toContainText(insurer);
                    else await expect(publicInfo).toContainText(insurer);
                    await decide(update);
                    await user.reload();
                    if (add) await expect(publicInfo).toContainText(insurer);
                    else {
                        await expect(publicInfo).not.toContainText(insurer);
                        await expect(user.locator('.pharmacy-profile-cover img')).toHaveCount(0);
                    }
                }
            } finally {
                await Promise.all(contexts.map((c) => c.close()));
            }
        },
    );
}
