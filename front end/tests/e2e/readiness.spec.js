import { expect, test } from 'playwright/test';
import { demoListing } from './demoListing.js';

const full = process.env.MAWJOOD_NAV_MATRIX === '1';
for (const mobile of [true, false]) for (const language of ['ar', 'en']) for (const theme of ['dark', 'light']) {
    if (!full && (mobile !== (language === 'ar') || mobile !== (theme === 'dark'))) continue;
    test.describe([mobile ? 'phone' : 'desktop', language, theme].join(' '), () => {
        test.use({
            isMobile: mobile, hasTouch: mobile,
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        });
        const click = element => mobile ? element.tap() : element.click();

        test.beforeEach(async ({ page, context, baseURL }) => {
            await context.route('**/*', async route => {
                const url = new URL(route.request().url());
                if (url.origin === baseURL) return route.continue();
                if (url.hostname === 'accounts.google.com') {
                    const callback = new URL(url.searchParams.get('redirect_uri'));
                    expect(callback.href).toBe(baseURL + '/auth/google/callback');
                    callback.searchParams.set('state', url.searchParams.get('state'));
                    callback.searchParams.set('error', 'access_denied');
                    return route.fulfill({ status: 302, headers: { location: callback.href } });
                }
                if (url.hostname === 'www.google.com') return route.fulfill({ body: 'Map destination' });
                return route.abort();
            });
            await page.addInitScript(value => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(value)),
                { language, theme });
        });

        test('open the selected medicine at its pharmacy purchase card', async ({ page }) => {
            const { pharmacy } = await demoListing(page);
            await page.goto('/search?search=Demo+Paracetamol+Tablets&lang=' + language);
            await click(page.locator('.medicine-profile-link[href*="/pharmacies/' + pharmacy + '?"]').first());
            await expect(page.locator('[data-featured]')).toBeInViewport({ ratio: 0.8 });
            const reserve = page.locator('[data-featured] .pharmacy-profile-primary');
            await expect(reserve).toBeEnabled();
            const card = page.locator('[data-featured]');
            const highlight = () => card.evaluate(el => getComputedStyle(el, '::after').animationName);
            expect(await highlight()).toBe('purchase-card-highlight');
            await expect(page.locator('[data-inventory-results]')).toHaveAttribute('aria-busy', 'false');
            await expect(reserve).toBeInViewport({ ratio: 1 });
            await expect.poll(async () => {
                const box = await page.locator('[data-featured]').boundingBox();
                return box.y >= 65 && box.y < 240;
            }).toBe(true);
            await reserve.click({ trial: true });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await expect.poll(highlight).toBe('none');
        });

        if (!mobile) test('multiple pharmacy packs open at the purchase buttons on a short desktop', async ({ page }) => {
            await page.setViewportSize({ width: 1366, height: 600 });
            const { pharmacy } = await demoListing(page);
            await page.goto('/search?search=Demo+Paracetamol&lang=' + language);
            const link = page.locator('.medicine-profile-link[href*="/pharmacies/' + pharmacy + '?"]').first();
            await expect(link).toHaveAttribute('href', /pack_search=/);
            await click(link);
            const cards = page.locator('.pharmacy-inventory-grid .pharmacy-inventory-card');
            await expect(cards.nth(1)).toBeVisible();
            const reserve = cards.first().locator('.pharmacy-profile-primary');
            await expect(reserve).toBeInViewport({ ratio: 1 });
            await page.evaluate(() => document.fonts.ready);
            const box = await reserve.boundingBox();
            expect(box.y + box.height).toBeLessThanOrEqual(580);
            expect((await cards.first().boundingBox()).y).toBeLessThan(135);
        });

        test('cancel Google sign-in and request recovery without disclosing account eligibility', async ({ page }) => {
            await page.goto('/login?lang=' + language);
            await click(page.locator('.account-google'));
            await expect(page).toHaveURL(/google=cancelled/);
            const toast = page.locator('.mw-toast-stack');
            await expect(toast).toContainText(/Google sign-in was cancelled|تسجيل الدخول بجوجل/);
            await click(page.locator('.account-options a'));
            await expect(page).toHaveURL(/forgot-password/);
            await page.locator('input[name=email]').fill('recovery-' + language + theme + mobile + '@example.test');
            await click(page.locator('.account-primary'));
            await expect(toast).toContainText(/reset link|رابط الاستعادة/);
        });

        test('retry an out-of-area position and open the pharmacy coordinates', async ({ page, context }) => {
            await page.goto('/my-profile?lang=' + language);
            await page.locator('input[name=email]').fill('playwright-customer@example.test');
            await page.locator('input[name=password]').fill('Playwright-test1!');
            await click(page.locator('.account-primary'));
            await click(page.getByRole('button', { name: /Add location|إضافة موقع/ }).first());
            const dialog = page.locator('.medicine-address-dialog[open]');
            await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            await context.grantPermissions(['geolocation']);
            await context.setGeolocation({ latitude: 51, longitude: 1 });
            const device = dialog.getByRole('button', { name: /Use device location|استخدم موقع الجهاز/ });
            await click(device);
            await expect(dialog).toContainText(/Device location is unavailable|تعذّر استخدام موقع الجهاز/);
            await context.setGeolocation({ latitude: 31.95, longitude: 35.91 });
            await page.route('**/places/reverse?*', route => route.fulfill({
                json: { data: { city: 'Amman', street: 'Garden Street', building: '12' } },
            }));
            await click(device);
            await expect(dialog.locator('[name=street]')).toHaveValue('Garden Street');
            await click(dialog.locator('.medicine-filter-heading button'));
            await expect(dialog).toBeHidden();

            const { pharmacy } = await demoListing(page);
            await page.goto('/pharmacies/' + pharmacy + '?lang=' + language);
            if (mobile) await click(page.locator('.pharmacy-profile-mobile-map > button'));
            const popup = page.waitForEvent('popup');
            await click(page.locator('.pharmacy-profile-directions:visible'));
            const map = await popup;
            await map.waitForURL('https://www.google.com/maps/dir/**');
            expect(new URL(map.url()).searchParams.get('destination')).toBe('31.9539,35.9106');
            await map.close();
            if (mobile) await click(page.locator('.pharmacy-profile-map-dialog header button'));
        });
    });
}

test('public directories serve concurrent reads on the isolated server', async ({ request, baseURL }) => {
    expect(baseURL).toBe('http://127.0.0.1:8992');
    const paths = [
        '/api/v1/medicines/suggestions', '/api/v1/pharmacies/suggestions',
        '/api/v1/medicines/search?search=Paracetamol', '/api/v1/medicines/catalog?search=Panadol',
    ];
    for (let round = 0; round < 5; round++) {
        await Promise.all(paths.map(async path => {
            const response = await request.get(path, { maxRedirects: 0 });
            expect(response.status()).toBe(200);
            expect(response.headers()['content-type']).toContain('application/json');
        }));
    }
});
