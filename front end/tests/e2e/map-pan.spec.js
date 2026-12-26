import { expect, test } from 'playwright/test';

for (const mobile of [false, true]) {
    test.describe(mobile ? 'touch map' : 'desktop map', () => {
        test.use({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
            isMobile: mobile, hasTouch: mobile });

        for (const language of ['ar', 'en']) {
            for (const theme of ['light', 'dark']) {
                test(`loaded streets stay visible during a pan in ${language} ${theme}`, async ({ page }) => {
                    await page.addInitScript(settings => {
                        localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings));
                    }, { language, theme });
                    // Control the tile response so the test also runs offline.
                    await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({
                        contentType: 'image/svg+xml',
                        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ddd"/><path stroke="white" stroke-width="6" d="M0 0L256 256"/></svg>',
                    }));
                    await page.goto('/search?lang=' + language + '&search=Demo%20Paracetamol%20Tablets');
                    if (mobile) await page.locator('.reference-mobile-map-toggle').first().tap();
                    const map = page.locator('.reference-search-map-frame .medicine-map');
                    const tiles = map.locator('.leaflet-tile-pane');
                    await expect(tiles.locator('.leaflet-tile-loaded').first()).toBeVisible();
                    await expect(map).not.toHaveAttribute('data-live-vector', '');
                    await map.scrollIntoViewIfNeeded();
                    const box = await map.boundingBox();
                    const x = Math.round(box.x + box.width * .7);
                    const y = Math.round(box.y + box.height * .65);
                    const touch = mobile && await page.context().newCDPSession(page);
                    if (mobile) {
                        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
                    } else {
                        await page.mouse.move(x, y);
                        await page.mouse.down();
                    }
                    try {
                        for (const offset of [12, 45, 80]) {
                            if (mobile) await touch.send('Input.dispatchTouchEvent', {
                                type: 'touchMove', touchPoints: [{ x: x - offset, y: y - offset }],
                            });
                            else await page.mouse.move(x - offset, y - offset);
                        }
                        await expect(map).toHaveAttribute('data-live-vector', '');
                        expect(await tiles.evaluate(el => getComputedStyle(el).visibility)).toBe('visible');
                        await expect(tiles.locator('.leaflet-tile-loaded').first()).toBeVisible();
                    } finally {
                        if (mobile) await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                        else await page.mouse.up();
                    }
                    await expect(tiles.locator('.leaflet-tile-loaded').first()).toBeVisible();
                });
            }
        }
    });
}
