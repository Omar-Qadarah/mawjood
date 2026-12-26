import { expect, test } from 'playwright/test';

test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });

for (const language of ['en', 'ar']) {
    for (const theme of ['light', 'dark']) {
        test(`directory storefronts keep shelves and search controls visible in ${language} ${theme}`, async ({ page }) => {
            test.setTimeout(60000);
            await page.addInitScript(settings => {
                localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings));
            }, { language, theme });

            for (const directory of ['medicine', 'pharmacy']) {
                await page.goto('/' + directory + '-directory?lang=' + language);
                const hero = page.locator('header:has(.directory-hero-search)');
                await expect(hero).toHaveAttribute('lang', language);
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                await page.evaluate(() => document.fonts.ready);
                for (const width of [320, 430, 680, 390]) {
                    await page.setViewportSize({ width, height: 844 });
                    await expect.poll(() => hero.evaluate(el => {
                        const heading = el.querySelector('h1').getBoundingClientRect();
                        const form = el.querySelector('form').getBoundingClientRect();
                        const bounds = el.getBoundingClientRect();
                        const layer = el.classList.contains('pharmacy-storefront') ? '::before' : null;
                        const size = getComputedStyle(el, layer).backgroundSize.split(' ')[0];
                        return size.endsWith('%') && parseFloat(size) <= 110 &&
                            heading.bottom <= form.top + 1 && form.bottom <= bounds.bottom + 1 &&
                            form.left >= bounds.left - 1 && form.right <= bounds.right + 1;
                    })).toBe(true);
                }

                const term = directory === 'medicine' ? 'Panadol' : 'Mawjood';
                await hero.locator('input[type=search]').fill(term);
                const results = page.waitForResponse(response => {
                    const url = new URL(response.url());
                    return directory === 'medicine'
                        ? url.pathname.endsWith('/medicines/catalog') && url.searchParams.get('search') === term
                        : url.pathname === '/pharmacy-directory/search' && response.request().postDataJSON()?.search === term;
                });
                await hero.locator('button[type=submit]').tap();
                expect((await results).ok()).toBe(true);
                await expect(page.locator('.directory-grid[aria-busy=false] .mw-heart')).toHaveCount(1);
            }
        });
    }
}
