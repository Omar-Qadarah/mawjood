import { expect, test } from 'playwright/test';

test('hover warms static files for one destination without requesting a page or changing styles', async ({ page }) => {
    await page.goto('/about?lang=en');
    const link = page.locator('a[href*="/medicine-directory"]:visible').first();
    await expect(link).toBeVisible();
    test.skip(!await page.evaluate(() => window.mawjood.settings.navigationAssets?.files?.length
        && matchMedia('(any-hover: hover)').matches), 'Requires a production build and mouse');
    const styles = () => page.evaluate(() => Array.from(document.styleSheets, sheet => sheet.href));
    const initial = await styles();
    const requests = [];
    page.on('request', request => {
        if (request.headers()['x-mawjood-page'] || request.url().includes('/build/assets/')) requests.push(request.url());
    });
    await link.hover();
    await page.mouse.move(1, 1);
    await page.waitForTimeout(400);
    expect(requests).toHaveLength(0);
    await link.hover();
    await page.waitForTimeout(700);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.length).toBeLessThanOrEqual(16);
    expect(requests.every(url => /\/build\/assets\/[^/]+\.(js|css)$/.test(url))).toBeTruthy();
    expect(await styles()).toEqual(initial);
    const count = requests.length;
    await page.locator('a[href*="/pharmacy-directory"]:visible').first().hover();
    await page.waitForTimeout(500);
    expect(requests).toHaveLength(count);
    await link.click();
    await expect(page).toHaveURL(/\/medicine-directory/);
});
