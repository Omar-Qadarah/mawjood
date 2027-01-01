import { expect, test } from 'playwright/test';

for (const [directory, endpoint, language, theme, width, columns] of [
    ['medicine', '/api/v1/medicines/catalog', 'ar', 'dark', 390, 1],
    ['medicine', '/api/v1/medicines/catalog', 'en', 'light', 430, 1],
    ['pharmacy', '/pharmacy-directory/search', 'en', 'light', 1440, 4],
    ['medicine', '/api/v1/medicines/catalog', 'en', 'dark', 768, 2],
]) {
    test(`${directory} placeholders follow the ${width}px grid and clear after loading`, async ({ page, baseURL }) => {
        await page.setViewportSize({ width, height: 850 });
        await page.addInitScript(prefs => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(prefs)), { language, theme });
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== baseURL) return route.abort();
            if (url.pathname === endpoint) await gate;
            return route.continue();
        });
        try {
            await page.goto('/' + directory + '-directory?lang=' + language);
            const grid = page.locator('.directory-grid');
            const placeholders = grid.locator('.mw-placeholder');
            await expect(placeholders).toHaveCount(8);
            await expect(grid.getByRole('status')).toHaveCount(1);
            await expect(grid.getByRole('status')).toContainText(language === 'ar' ? 'جارٍ' : 'Loading');
            await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
            const first = placeholders.first().locator('.mw-placeholder-shapes');
            await expect(first).toHaveCSS('animation-name', 'mw-loading-pulse');
            await expect(grid).toHaveCSS('direction', language === 'ar' ? 'rtl' : 'ltr');
            const layout = () => grid.evaluate(node => ({
                columns: getComputedStyle(node).gridTemplateColumns.split(' ').length,
                overflow: node.scrollWidth - node.clientWidth,
            }));
            expect(await layout()).toEqual({ columns, overflow: 0 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await expect(first).toHaveCSS('animation-name', 'none');
            release();
            await expect(placeholders).toHaveCount(0);
            await expect(grid.locator('.directory-card').first()).toBeVisible();
            expect(await layout()).toEqual({ columns, overflow: 0 });
        } finally {
            release();
        }
    });
}

test('home keeps its search available and clears both shelves on failure', async ({ page, baseURL }) => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== baseURL) return route.abort();
        if (url.pathname === '/api/v1/customer/home') {
            await gate;
            return route.fulfill({ status: 503, json: {} });
        }
        return route.continue();
    });
    try {
        await page.goto('/?lang=en');
        await expect(page.locator('.mw-loading-shelf')).toHaveCount(2);
        await expect(page.locator('main input[placeholder="Medicine name"]').first()).toBeEnabled();
        release();
        await expect(page.locator('.mw-loading-shelf')).toHaveCount(0);
        await expect(page.getByText(/Could not load governorates/)).toBeVisible();
    } finally {
        release();
    }
});
