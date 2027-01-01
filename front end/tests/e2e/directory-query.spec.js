import { expect, test } from 'playwright/test';

for (const mobile of [false, true]) {
    for (const language of ['ar', 'en']) {
        for (const theme of ['dark', 'light']) {
            test(`catalog retry and freshness ${mobile ? 'mobile' : 'desktop'} ${language} ${theme}`, async ({ browser, baseURL }) => {
                const context = await browser.newContext({
                    baseURL, serviceWorkers: 'block', isMobile: mobile, hasTouch: mobile,
                    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
                });
                try {
                    const page = await context.newPage();
                    const errors = [];
                    page.on('pageerror', error => errors.push(error.name));
                    await page.addInitScript(settings => {
                        localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings));
                    }, { language, theme });
                    let calls = 0;
                    await context.route('**/*', route => {
                        const url = new URL(route.request().url());
                        if (url.origin !== baseURL) return route.abort();
                        if (url.pathname === '/api/v1/medicines/catalog') {
                            calls++;
                            if (calls === 1) return route.fulfill({ status: 503, json: { message: 'Temporary failure' } });
                        }
                        return route.continue();
                    });
                    await page.goto('/medicine-directory?lang=' + language);
                    await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                    await expect(page.locator('html')).toHaveAttribute('lang', language);
                    const retry = page.locator('.directory-status button');
                    await expect(retry).toBeVisible();
                    expect(calls).toBe(1);
                    if (mobile) await retry.tap();
                    else await retry.click();
                    await expect(page.locator('.directory-grid article').first()).toBeVisible();
                    expect(calls).toBe(2);
                    await page.reload();
                    await expect(page.locator('.directory-grid article').first()).toBeVisible();
                    expect(calls).toBe(3);
                    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
                    expect(errors).toEqual([]);
                } finally {
                    await context.close();
                }
            });
        }
    }
}

