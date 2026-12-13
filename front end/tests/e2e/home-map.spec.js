import { expect, test } from 'playwright/test';

for (const language of ['ar', 'en']) {
    test('home tour paints the map in ' + language, async ({ page }) => {
        await page.goto('/?lang=' + language);
        await expect(page.locator('.reference-map-tour')).toBeVisible();
        const canvas = page.locator('.reference-home-map canvas');
        await expect(canvas).toBeVisible();
        await expect.poll(() => canvas.evaluate(element => {
            const sample = document.createElement('canvas');
            sample.width = sample.height = 64;
            const context = sample.getContext('2d');
            context.drawImage(element, 0, 0, 64, 64);
            return new Set(new Uint32Array(context.getImageData(0, 0, 64, 64).data.buffer)).size;
        })).toBeGreaterThan(1);
    });
}
