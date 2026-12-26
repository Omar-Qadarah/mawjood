import { expect, test } from 'playwright/test';

const initial = 'Playwright-test1!';

async function signIn(page, role, password) {
    const target = role === 'customer' ? '/my-profile' : '/' + role;
    await page.goto(target + '?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(url => url.pathname === target);
    await page.locator('.owner-layout, .admin-root, .customer-profile-card').first().waitFor();
}
test.use({ proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' } });

for (const mobile of [true, false]) {
    test.describe(mobile ? 'phone' : 'desktop', () => {
        test.use({ isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
        for (const role of ['customer', 'owner', 'admin']) {
            for (const [language, theme] of [['en','light'], ['ar','dark'], ['ar','light'], ['en','dark']]) {
                test(role + ' ' + language + ' ' + theme + ' sign out and protected navigation', async ({ page }) => {
                    test.setTimeout(60000);
                    page.setDefaultTimeout(9000);
                    const path = role === 'customer' ? '/my-profile' : '/' + role;
                    const login = role === 'admin' ? '/admin/login' : '/login';
                    const click = selector => mobile ? page.locator(selector).tap() : page.locator(selector).click();

                    await signIn(page, role, initial);
                    await page.evaluate(settings => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)), { language, theme });
                    const url = path + '?lang=' + language;
                    await page.goto(url);
                    await expect(page.locator('html')).toHaveAttribute('lang', language);
                    await expect(page.locator(role === 'customer' ? 'html' : '.owner-layout, .admin-root').first()).toHaveAttribute(role === 'customer' ? 'data-customer-theme' : 'data-theme', theme);
                    const other = await page.context().newPage();
                    await other.goto(url);
                    await expect(other.locator('h1').first()).toBeVisible();
                    await page.bringToFront();
                    if (role !== 'customer') {
                        const open = async () => {
                            if (mobile) {
                                if (!await page.locator('.management-exit:visible').count()) await click('[data-destination=more]:visible');
                                await click('.management-exit:visible');
                            } else {
                                await click(role === 'admin' ? '.admin-account:visible' : '.owner-sidebar-account:visible');
                                await click(role === 'admin' ? '.admin-account-menu:visible button:last-child' : '.owner-sidebar-account-menu:visible button:last-child');
                            }
                        };
                        await open();
                        await click('dialog[open] form button[type=button]:visible');
                        await expect(page.locator('.admin-dialog:visible,.owner-account-dialog:visible')).toHaveCount(0);
                        await open();
                        await page.route('**/*logout*', route => route.abort(), { times: 1 });
                        await click('dialog[open] form button[type=submit]:visible');
                        await expect(page.getByRole('alert').last()).toBeVisible();
                    }
                    if (!mobile && role === 'customer') await click('.reference-account-avatar:visible');
                    const logout = page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('logout'));
                    await click(role === 'customer' ? (mobile ? '.mw-exit button:visible' : '.reference-account-menu button[type=submit]:visible') : 'dialog[open] form button[type=submit]:visible');
                    expect([200,204,303]).toContain((await logout).status());
                    await page.waitForURL(u => u.pathname !== path);
                    await other.reload();
                    await expect(other).toHaveURL(u => u.pathname === login);
                    await other.close();
                    await page.goBack();
                    await expect(page.locator('.owner-layout,.admin-root,.customer-profile-card').first()).not.toBeVisible();
                    await page.goto(url);
                    await expect(page).toHaveURL(u => u.pathname === login);
                });
            }
        }
    });
}
