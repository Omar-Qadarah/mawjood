import { expect, test } from 'playwright/test';

for (const mobile of [true, false]) {
    test.describe(mobile ? 'phone' : 'desktop', () => {
        test.use({
            isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        });

        test('pharmacy startup respects filters and retries with fresh data', async ({ page, baseURL }) => {
            const calls = [];
            const language = mobile ? 'ar' : 'en';
            await page.addInitScript(() => sessionStorage.setItem('mawjood.page-size.customer.pharmacies', '24'));
            await page.route('**/*', route => {
                const request = route.request();
                const url = new URL(request.url());
                if (url.origin !== baseURL) return route.abort();
                if (url.pathname === '/pharmacy-directory/search') {
                    calls.push(request.postDataJSON());
                    if (calls.length === 1) return route.fulfill({ status: 503, json: {} });
                }
                return route.continue();
            });
            await page.goto('/pharmacy-directory?lang=' + language + '&governorate=Amman&location=none');
            const retry = page.locator('.directory-status button');
            await expect(retry).toBeVisible();
            expect(calls).toHaveLength(1);
            expect(calls[0]).toMatchObject({ governorate: 'Amman', ignore_saved_location: true, page: 1, per_page: 24 });
            const ready = page.locator('.directory-grid[aria-busy=false]');
            if (mobile) await retry.tap();
            else await retry.click();
            await expect(ready).toBeVisible();
            await expect(page.locator('.directory-result-head [role=status]')).toBeVisible();
            expect(calls).toEqual([calls[0], calls[0]]);
            await page.goto('/pharmacy-directory?lang=' + language + '&governorate=invalid');
            await expect(page.locator('.directory-result-head [role=status]')).toBeVisible();
            expect(calls).toHaveLength(3);
            expect(calls[2]).toMatchObject({ governorate: '', ignore_saved_location: false, page: 1 });
        });
    });
}
