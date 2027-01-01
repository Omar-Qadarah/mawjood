import { expect, test } from 'playwright/test';
import { demoListing } from './demoListing';

const password = 'Playwright-test1!';

async function signIn(page, role) {
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

for (const mobile of [true, false]) for (const language of ['ar', 'en']) for (const theme of ['light', 'dark']) {
    test.describe([mobile ? 'phone' : 'desktop', language, theme].join(' '), () => {
        test.use({ isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
        test('exact JOD review and two fast confirmation clicks hold one order', async ({ page, baseURL }) => {
            test.setTimeout(75000);
            await page.route('**/*', route => new URL(route.request().url()).origin === baseURL
                ? route.continue() : route.abort());
            await page.goto('/my-reservations?lang=en');
            await signIn(page, 'customer');
            await expect(page.locator('.customer-bookings')).toBeVisible();
            const stock = await demoListing(page);
            await page.evaluate(settings => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)),
                { language, theme });
            const url = '/reserve?' + new URLSearchParams({ ...stock, lang: language });
            await page.goto(url);
            await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            const quantity = page.locator('.reservation-line-quantity');
            const submit = page.locator('.reservation-booking-grid aside button.primary');
            const available = Number(await quantity.getAttribute('max'));
            await quantity.fill('3');
            await expect(page.locator('.reservation-line-total bdi')).toHaveText('JOD 6.75');
            await page.reload();
            await expect(quantity).toHaveValue('3');
            if (mobile) await submit.tap();
            else await submit.click();
            await expect(page.locator('.reservation-totals bdi')).toHaveText(['JOD 6.75', 'JOD 0.338', 'JOD 7.088']);
            let count = 0;
            let release;
            const pending = new Promise(resolve => { release = resolve; });
            await page.route('**/api/v1/reservations', async route => {
                if (route.request().method() === 'POST') {
                    count++;
                    await pending;
                }
                await route.fallback();
            });
            const created = page.waitForResponse(r => r.url().endsWith('/api/v1/reservations') && r.request().method() === 'POST');
            await submit.scrollIntoViewIfNeeded();
            try {
                if (mobile) {
                    const { x, y, width, height } = await submit.boundingBox();
                    for (let i = 0; i < 2; i++) await page.touchscreen.tap(x + width / 2, y + height / 2);
                } else await submit.dblclick();
                await expect(submit).toBeDisabled();
                await expect.poll(() => count).toBe(1);
            } finally { release(); }
            const response = await created;
            expect(response.status()).toBe(201);
            const { data } = await response.json();
            expect(data.items).toHaveLength(1);
            expect(Number(data.items[0].quantity)).toBe(3);
            expect(Number(data.pricing.total)).toBe(7.088);
            await expect(page.locator('.customer-booking-status')).toHaveAttribute('data-status', 'pending');
            expect(count).toBe(1);
            const readStock = async () => {
                const r = await page.request.get('/api/v1/pharmacies/' + stock.pharmacy + '/medicines',
                    { params: { listing: stock.listing } });
                expect(r.ok()).toBeTruthy();
                return Number((await r.json()).data[0].available_quantity);
            };
            expect(await readStock()).toBe(available - 3);
            await page.locator('.customer-booking-details .destructive-action').click();
            const form = page.locator('.customer-cancel-confirmation');
            await form.locator('select').selectOption('ordered_by_mistake');
            await form.locator('[type=submit]').click();
            await expect(page.locator('.customer-booking-status')).toHaveAttribute('data-status', 'cancelled');
            expect(await readStock()).toBe(available);
        });
    });
}
