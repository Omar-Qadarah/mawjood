import { expect, test } from 'playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
    const origin = new URL(baseURL).origin;
    await page.route(/^https?:\/\//, route =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
});

test('smart search ignores a cancelled result and supports another search', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify({ theme: 'dark', language: 'ar' })));
    let requests = 0;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/medicines/smart-search', async route => {
        const first = ++requests === 1;
        if (first) await pending;
        await route.fulfill({ json: { suggested_term: first ? 'Ignored' : 'Panadol' } });
    });
    await page.goto('/medicine-directory?lang=ar');
    const input = page.locator('.directory-hero-search input[type=search]');
    const options = page.getByRole('button', { name: 'طرق البحث' });
    const trigger = page.getByRole('button', { name: 'البحث الذكي', exact: true });
    await input.fill('Panadol Extra');
    await options.click();
    await trigger.click();
    const dialog = page.locator('.smart-search-dialog');
    await expect(dialog).toHaveAttribute('data-theme', 'dark');
    await expect(dialog).toContainText('Panadol Extra');
    await expect.poll(() => requests).toBe(1);
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(options).toBeFocused();
    release();
    await expect(input).toHaveValue('Panadol Extra');
    await options.click();
    await trigger.click();
    await expect(input).toHaveValue('Panadol');
    await expect(dialog).toHaveCount(0);
    expect(requests).toBe(2);
});

for (const [role, section] of [['admin', 'Medicines'], ['owner', 'Inventory']]) {
    test(role + ' can cancel smart search without closing the surrounding workspace', async ({ page }) => {
        await page.goto('/' + role);
        await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL(url => url.pathname === '/' + role && url.searchParams.get('lang') === 'en');
        if (role === 'admin') await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
        await page.locator('nav').getByText(section, { exact: true }).first().click();
        await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
        if (role === 'owner') await page.keyboard.press('Control+k');
        const scope = role === 'owner' ? page.locator('.owner-toolbar-dialog') : page.locator('.admin-root');
        const trigger = scope.getByRole('button', { name: 'Smart search', exact: true }).first();
        const field = trigger.locator('xpath=../..').locator('input[type=search]').first();
        await field.fill('Panadol Extra');
        let release;
        const pending = new Promise(resolve => { release = resolve; });
        await page.route('**/medicines/smart-search', async route => {
            await pending;
            await route.fulfill({ json: { suggested_term: 'Ignored' } });
        });
        await trigger.click();
        const dialog = page.locator('.smart-search-dialog');
        await expect(dialog).toContainText('Checking the medicine name');
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        release();
        await expect(trigger).toBeFocused();
        await expect(field).toHaveValue('Panadol Extra');
    });
}
