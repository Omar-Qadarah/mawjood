import { expect, test } from 'playwright/test';
import { deviceVariants } from './browserSessions.js';

for (const { mobile, lang: language, theme } of deviceVariants('1')) {
    test((mobile ? 'mobile' : 'desktop') + ' ' + theme + ' home overlaps shelf data with startup and loads leading photos once in ' + language, async ({ browser, baseURL }) => {
        const page = await browser.newPage({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
        await page.addInitScript(settings => {
            localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings));
            const observer = new MutationObserver(() => {
                if (!document.querySelector('header,[role=banner]')) return;
                performance.mark('home-header-mounted');
                observer.disconnect();
            });
            observer.observe(document, { childList: true, subtree: true });
        }, { language, theme });
        const requests = [];
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin !== baseURL) return route.abort();
            requests.push(url.pathname + url.search);
            return route.continue();
        });
        try {
            await page.goto('/?lang=' + language);
            await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
            // Desktop photos are intentionally deferred until the gallery enters the viewport.
            if (!mobile) await page.locator('.reference-city-card').first().scrollIntoViewIfNeeded();
            const cards = page.locator('.reference-city-card img');
            await expect(cards.first()).toBeVisible();
            await expect.poll(() => cards.evaluateAll(nodes =>
                nodes.slice(0, 2).filter(img => img.complete && img.naturalWidth > 0).length
            )).toBe(2);
            const shelf = requests.filter(url => url.startsWith('/api/v1/customer/home?'));
            expect(shelf).toEqual(['/api/v1/customer/home?shelf=1']);
            const times = await page.evaluate(path => ({
                request: performance.getEntriesByName(new URL(path, location.href).href)[0]?.startTime,
                header: performance.getEntriesByName('home-header-mounted')[0]?.startTime,
            }), shelf[0]);
            expect(times.request).toBeLessThan(times.header);
            const images = await cards.evaluateAll(nodes => nodes.slice(0, 2).map(img => img.getAttribute('src')));
            for (const src of images) {
                const url = new URL(src, baseURL);
                expect(url.origin).toBe(baseURL);
                expect(requests.filter(path => path === url.pathname + url.search)).toHaveLength(1);
            }
            expect(errors).toEqual([]);
        } finally {
            await page.close();
        }
    });
}
