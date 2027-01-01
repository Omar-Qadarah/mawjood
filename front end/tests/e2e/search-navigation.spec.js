import { expect, test } from 'playwright/test';

const proxy = { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' };
async function login(page, role) {
    const path = '/' + role;
    await page.goto(path + '?lang=en');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL(url => url.pathname === path);
}

const full = process.env.MAWJOOD_NAV_MATRIX === '1';
for (const mobile of [false, true]) for (const language of ['en', 'ar']) for (const theme of ['light', 'dark']) {
    const ar = language === 'ar';
    if (!full && (mobile !== ar || ar !== (theme === 'dark'))) continue;
    const variant = [mobile ? 'phone' : 'desktop', language, theme].join(' ');
    test.describe(variant, () => {
        test.use({ proxy, isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
        const click = el => mobile ? el.tap() : el.click();
        const configure = page => page.evaluate(value => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(value)), { language, theme });
        test.beforeEach(async ({ page }) => {
            test.setTimeout(55000);
            page.setDefaultTimeout(8500);
            page.on('pageerror', error => expect.soft(error.message).toBe(''));
        });

        test('directory submit sends the typed term', async ({ page }) => {
            await page.goto('/about?lang=' + language);
            await configure(page);
            for (const [kind, term] of [['medicine', ar ? 'بانادول' : 'Panadol'], ['pharmacy', ar ? 'موجود' : 'Mawjood']]) {
                await page.goto('/' + kind + '-directory?lang=' + language);
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                const form = page.locator('.directory-hero-search');
                const input = form.locator('input[type=search]');
                await input.fill(term);
                const result = page.waitForResponse(response => {
                    const url = new URL(response.url());
                    return kind === 'medicine'
                        ? url.pathname.endsWith('/medicines/catalog') && url.searchParams.get('search') === term
                        : url.pathname.endsWith('/pharmacy-directory/search') && response.request().postDataJSON()?.search === term;
                });
                await click(form.locator('button[type=submit]'));
                expect((await result).ok()).toBe(true);
                await expect(input).not.toBeFocused();
                await expect(page.locator('.directory-grid')).toBeVisible();
            }
        });

        test('directory suggestions apply the selected name', async ({ page }) => {
            await page.goto('/about?lang=' + language);
            await configure(page);
            for (const [kind, term] of [['medicine', ar ? 'بانادول' : 'Panadol'], ['pharmacy', ar ? 'موجود' : 'Mawjood']]) {
                await page.goto('/' + kind + '-directory?lang=' + language);
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                await expect(page.locator('html')).toHaveAttribute('lang', language);
                const input = page.locator('.directory-hero-search input[type=search]');
                await click(input);
                const start = Date.now();
                await input.fill(term);
                const option = page.locator('.medicine-hints [role=option]').first();
                await expect(option).toBeVisible();
                console.log('suggest', variant, kind, Date.now() - start);
                const name = await option.locator('bdi').innerText();
                if (mobile) await option.tap();
                else {
                    await input.press('ArrowDown');
                    await input.press('Enter');
                }
                await expect(input).toHaveValue(name);
                await expect(option).toBeHidden();
                await expect(page.locator('.directory-grid')).toContainText(name);
            }
        });

        for (const role of ['owner', 'admin']) test(role + ' search and navigation', async ({ page }) => {
            const admin = role === 'admin';
            const key = admin ? 'section' : 'view';
            const path = '/' + role + '?lang=' + language + '&' + key + '=';
            await login(page, role);
            const root = page.locator(admin ? '.admin-root' : '.owner-layout').first();
            await root.waitFor();
            await configure(page);
            await page.goto(path + (admin ? 'audit' : 'stock-history'));
            await expect(root).toHaveAttribute('data-theme', theme);
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            if (admin) {
                const row = page.locator('.admin-activity-row').first();
                await expect(row).toBeVisible();
                const query = page.locator('.admin-activity-filters input[type=search]');
                await query.fill('no-such-entry-123456');
                await expect(row).toBeHidden();
                await query.clear();
                await click(row);
                await expect(page.locator('.admin-activity-details .admin-review-context')).toBeVisible();
                await page.goBack();
                await expect(row).toBeVisible();
            } else {
                const input = page.locator('.owner-today-search-row input[type=search]');
                const movement = page.locator('.owner-movement-row');
                await expect(movement.first()).toBeVisible();
                await input.fill('DEMO-PAR-01');
                await expect(movement).toHaveCount(1);
                await expect(movement.first()).toContainText('DEMO-PAR-01');
                await input.fill('invalid-batch-555');
                await click(page.locator('.owner-today-empty button'));
                await expect(movement.first()).toBeVisible();
            }
            if (mobile) {
                await click(page.locator('[data-destination="' + (admin ? 'search' : 'more') + '"]'));
                if (!admin) await click(page.locator('.management-more .management-links button').first());
            } else {
                await page.locator('h1').first().click();
                await page.keyboard.press('Shift+Slash');
                await expect(page.locator('.mw-keys')).toBeVisible();
                await page.keyboard.press('Escape');
                await page.keyboard.press('Control+k');
            }
            const search = page.locator('.owner-toolbar-dialog input[type=search]');
            await search.fill('nomatch-987987');
            await expect(page.locator('.owner-toolbar-results')).toHaveAttribute('aria-busy', 'false');
            await search.fill(ar ? 'باراسيتامول' : 'Paracetamol');
            const label = admin ? (ar ? 'الأدوية' : 'Medicines') : (ar ? 'المخزون' : 'Inventory');
            const hit = page.locator('.owner-toolbar-result-group[aria-label="' + label + '"] button').first();
            await click(hit);
            await expect(search).toBeHidden();
            await expect.poll(() => new URL(page.url()).searchParams.get(key)).toBe(admin ? 'medicines' : 'inventory');
            await expect(page.locator('body')).toContainText(/Paracetamol|باراسيتامول/i);
        });
    });
}
