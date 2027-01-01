import { expect, test } from 'playwright/test';
import { deviceVariants } from './browserSessions';

for (const { mobile, lang, theme } of deviceVariants('1')) {
    test(`catalog cards and map · ${mobile ? 'mobile' : 'desktop'} ${lang} ${theme}`, async ({ browser, baseURL }) => {
        const page = await browser.newPage({ baseURL, isMobile: mobile, hasTouch: mobile,
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, serviceWorkers: 'block' });
        try {
            await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
            await page.addInitScript(prefs => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(prefs)), { language: lang, theme });
            const go = path => page.goto(path + (path.includes('?') ? '&' : '?') + 'lang=' + lang);
            const check = async selector => {
                const card = page.locator(selector).first();
                await expect(card).toBeVisible();
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                await expect(page.locator('html')).toHaveAttribute('lang', lang);
                await card.scrollIntoViewIfNeeded();
                await expect(card.locator('.capture-toggle')).toHaveCount(0);
                const height = await card.evaluate(el => el.offsetHeight);
                const media = card.locator('.capture-media');
                await expect(media).toBeVisible();
                if (!mobile) await card.hover();
                if (selector === '.directory-card') {
                    await expect(card).not.toHaveAttribute('data-expanded', 'true');
                    await expect(media.locator('img').first()).toHaveCSS('object-fit', 'contain');
                } else {
                    await expect(card).toHaveAttribute('data-expanded', String(!mobile));
                }
                // Without mouse hover the pharmacy cover fills the card behind the gradient.
                const photoHeight = () => media.evaluate(el => el.offsetHeight);
                if (mobile && selector === '.pharmacy-directory-card') {
                    expect(await photoHeight()).toBe(await card.evaluate(el => el.clientHeight));
                } else {
                    await expect.poll(photoHeight).toBeLessThan(height * .65);
                }
                expect(await card.evaluate(el => el.offsetHeight)).toBe(height);
                expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
                return card;
            };
            await go('/');
            const home = page.locator('.reference-shelf-card').first();
            await expect(home).toBeVisible();
            const initial = await home.locator('.reference-shelf-media').evaluate(el => el.offsetHeight);
            await home.hover();
            await expect(home.locator('.capture-toggle')).toHaveCount(0);
            expect(await home.locator('.reference-shelf-media').evaluate(el => el.offsetHeight)).toBe(initial);
            await go('/medicine-directory');
            const drug = await check('.directory-card');
            const bookingAssets = await page.evaluate(() => performance.getEntriesByType('resource')
                .filter(entry => /\/build\/assets\/(ReservationPage|PickupCheckout)-/.test(entry.name))
                .map(entry => entry.name));
            expect(bookingAssets).toEqual([]);
            await drug.locator('.mw-heart')[mobile ? 'tap' : 'click']();
            await expect(drug.locator('.mw-heart')).toHaveAttribute('aria-pressed', 'true');
            await expect(drug.locator('.directory-action')).toHaveAttribute('href', /medicine_id=/);
            await go('/pharmacy-directory?location=none');
            const store = await check('.pharmacy-directory-card');
            await store.locator('.mw-heart')[mobile ? 'tap' : 'click']();
            await expect(store.locator('.mw-heart')).toHaveAttribute('aria-pressed', 'true');
            await page.locator('.directory-layout button').last().click();
            await expect(page.locator('.directory-grid[data-list] .pharmacy-directory-card').first()).toBeVisible();
            await go('/favorites');
            await check('.mw-favorite-card');
            await page.locator('.mw-favorites-toggle button').last().click();
            await check('.mw-favorite-card');
            await go('/search?search=Demo%20Paracetamol%20Tablets');
            const offer = await check('.reference-offer');
            const pin = page.locator('.medicine-map-pin').first();
            if (!mobile) {
                await expect(page.locator('.medicine-map-pin.reference-highlight').first()).toBeVisible();
                await pin.focus();
                await expect(page.locator('.reference-offer.map-linked').first()).toBeVisible();
                await pin.blur();
                await expect(page.locator('.reference-offer.map-linked')).toHaveCount(0);
            }
            await offer.locator('.reference-offer-packages').click();
            await expect(page.locator('.offer-dialog[open]')).toBeVisible();
            await page.locator('.offer-dialog[open] .offer-dialog-header button').click();
            if (mobile) {
                const map = page.locator('.reference-mobile-map-toggle[aria-expanded]').first();
                await map.tap();
                await expect(pin).toBeVisible();
                await pin.tap();
                await expect(page.locator('.medicine-map-pin').first()).toBeVisible();
            }
        } finally { await page.context().close(); }
    });
}
