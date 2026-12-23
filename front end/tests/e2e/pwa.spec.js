import { expect, test } from 'playwright/test';

for (const [language, width, heading] of [['ar', 390, 'أنت غير متصل بالإنترنت'], ['en', 1366, 'You’re offline']]) {
    test('installed web app recovers safely without caching account pages (' + language + ')', async ({ page, context, baseURL }) => {
        await page.setViewportSize({ width, height: 840 });
        await context.route(/^https?:/, route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
        await page.goto('/?lang=' + language);
        await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
        const manifest = await (await page.request.get('/manifest.webmanifest')).json();
        expect(manifest.display).toBe('standalone');
        expect(manifest.icons.map(icon => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
        await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
        await page.reload();
        await expect(page.getByRole('banner')).toBeVisible();
        await page.evaluate(() => fetch('/api/v1/live-updates').catch(() => null));
        const paths = await page.evaluate(async () => {
            const names = (await caches.keys()).filter(key => key.startsWith('mawjood-public-'));
            const keys = await Promise.all(names.map(async key => (await caches.open(key)).keys()));
            return keys.flat().map(key => new URL(key.url).pathname);
        });
        expect(paths).toContain('/pwa/offline.html');
        expect(paths.filter(path => !/^\/(pwa|build\/assets)\//.test(path))).toEqual([]);
        try {
            await context.setOffline(true);
            await page.goto('/my-reservations?lang=' + language);
            await expect(page.getByRole('heading')).toHaveText(heading);
            expect(await page.evaluate(() => fetch('/api/v1/live-updates').then(() => true, () => false))).toBe(false);
        } finally {
            await context.setOffline(false);
        }
        await page.getByRole('button').click();
        await expect(page).toHaveURL(/\/login(\?|$)/);
    });
}
