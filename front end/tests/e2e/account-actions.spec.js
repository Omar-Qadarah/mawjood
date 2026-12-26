import { expect, test } from 'playwright/test';

const initial = 'Playwright-test1!';
const changed = 'Updated-local2!';

async function signIn(page, role, password) {
    const target = role === 'customer' ? '/my-profile' : '/' + role;
    await page.goto(target + '?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(url => url.pathname === target);
    await page.locator('.owner-layout, .admin-root, .customer-profile-card').first().waitFor();
}

async function openPassword(page, role, language, theme) {
    const path = { customer: '/my-profile?section=settings', owner: '/owner?view=owner-profile', admin: '/admin?section=profile' };
    await page.evaluate(settings => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)), { language, theme });
    await page.goto(path[role] + '&lang=' + language);
    await expect(page.locator('html')).toHaveAttribute('lang', language);
    if (role === 'customer') await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
    else {
        await expect(page.locator('.owner-layout, .admin-root').first()).toHaveAttribute('data-theme', theme);
        const scope = role === 'admin' && page.viewportSize().width >= 1024 && theme === 'dark'
            ? page.getByRole('toolbar') : role === 'admin' ? page.locator('main') : page;
        await scope.getByRole('button', { name: language === 'ar' ? 'تغيير كلمة السر' : 'Change password', exact: true }).click();
    }
    const form = page.locator('form:has(input[name=password_confirmation])');
    await expect(form).toBeVisible({ timeout: 12000 });
    return form;
}

async function fill(form, current, password, confirmation = password) {
    await form.locator('[name=current_password]').fill(current);
    await form.locator('[name=password]').fill(password);
    await form.locator('[name=password_confirmation]').fill(confirmation);
}

for (const mobile of [true, false]) {
    test.describe(mobile ? 'phone' : 'desktop', () => {
        test.use({ isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });

        test('customer rejects broken photos and can discard a replacement without uploading', async ({ page, baseURL }) => {
            await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
            await signIn(page, 'customer', initial);
            const uploads = [];
            page.on('request', request => {
                if (request.url().endsWith('/customer/profile/avatar')) uploads.push(request.method());
            });
            const picker = page.locator('.customer-profile-photo input[type=file]');
            const draft = page.locator('.customer-profile-photo-draft');
            const select = buffer => picker.setInputFiles({ name: 'preview.png', mimeType: 'image/png', buffer });
            await select(Buffer.from('broken'));
            await expect(page.getByRole('alert').last()).toContainText('JPG');
            await expect(draft).toHaveCount(0);

            await select(await page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 120 } }));
            await expect(draft.locator('.primary')).toBeEnabled();
            const cancel = draft.locator('.secondary');
            if (mobile) await cancel.tap();
            else await cancel.click();
            await expect(draft).toHaveCount(0);
            expect(uploads).toEqual([]);
        });

        for (const role of ['customer', 'owner', 'admin']) {
            test(role + ' password errors, retry and session renewal', async ({ page, baseURL, browser }) => {
                test.setTimeout(150000);
                await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
                await signIn(page, role, initial);
                let password = initial;
                const endpoint = '**/profile/password';
                for (const [language, theme] of [['ar', 'dark'], ['en', 'light'], ['ar', 'light'], ['en', 'dark']]) {
                    const form = await openPassword(page, role, language, theme);
                    const next = password === initial ? changed : initial;
                    const button = form.locator('button[type=submit],button.primary').first();
                    const press = () => mobile ? button.tap() : button.click();
                    const alert = page.getByRole('alert').last();
                    await fill(form, password, next, next + 'x');
                    await press();
                    await expect(alert).toContainText(language === 'ar' ? 'غير متطابق' : 'do not match');

                    await fill(form, 'Incorrect-local5!', next);
                    const rejected = page.waitForResponse(endpoint);
                    await press();
                    expect((await rejected).status()).toBe(422);
                    await expect(alert).toContainText(language === 'ar' ? 'الحالية غير صحيحة' : 'current password is incorrect');

                    await fill(form, password, next);
                    await page.route(endpoint, route => route.abort(), { times: 1 });
                    await press();
                    await expect(alert).toContainText(role === 'customer'
                        ? (language === 'ar' ? 'اتصالك' : 'connection')
                        : (language === 'ar' ? 'تعذّر تغيير' : 'Could not change'));

                    let attempts = 0;
                    const delay = async route => {
                        attempts++;
                        await new Promise(resolve => setTimeout(resolve, 350));
                        await route.continue();
                    };
                    await page.route(endpoint, delay);
                    const result = page.waitForResponse(endpoint);
                    await press();
                    await expect(button).toBeDisabled();
                    await button.evaluate(element => element.click());
                    expect((await result).status()).toBe(204);
                    await page.unroute(endpoint, delay);
                    expect(attempts).toBe(1);
                    if (role === 'customer') await expect(form.locator('[name=password]')).toHaveValue('');
                    else await expect(form).toHaveCount(0);
                    password = next;
                }
                // A late live response can restore cookies cleared on the open page.
                const fresh = await browser.newContext({ baseURL, isMobile: mobile, hasTouch: mobile,
                    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
                try {
                    await fresh.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
                    await signIn(await fresh.newPage(), role, initial);
                } finally {
                    await fresh.close();
                }
            });
        }
    });
}
