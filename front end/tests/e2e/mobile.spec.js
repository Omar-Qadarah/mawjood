import { demoListing } from './demoListing.js';
import { expect, test } from 'playwright/test';

test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 640 } });

async function expectControlsToFit(group) {
    await expect(group).toBeVisible();
    expect(await group.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

for (const lang of ['ar', 'en']) {
    test(`phone search filters fit and respond to touch in ${lang}`, async ({ page }) => {
        await page.goto('/search?lang=' + lang + '&search=Demo%20Paracetamol%20Tablets');
        await page.locator('.filter-toggle').tap();
        const options = page.locator('.reference-explore-options');
        await expectControlsToFit(options);
        await page.locator('.filter-panel').evaluate(panel =>
            Promise.all(panel.getAnimations().map(animation => animation.finished)));
        for (const control of await options.locator('.reference-search-check, .reference-search-reset').all()) {
            const box = await control.boundingBox();
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(320);
        }
        const openNow = options.locator('.reference-search-check input').last();
        await expect(openNow).not.toBeChecked();
        await options.locator('.reference-search-check').last().tap();
        await expect(openNow).toBeChecked();
        await options.locator('.reference-search-reset').tap();
        await expect(openNow).not.toBeChecked();
    });

    test(`phone directory and landscape menu remain usable in ${lang}`, async ({ page }) => {
        for (const path of ['/pharmacy-directory', '/medicine-directory']) {
            await page.goto(path + '?lang=' + lang);
            const toolbar = page.locator('.directory-toolbar');
            const toggle = page.locator('.directory-filter-toggle');
            await expect(toolbar).toBeHidden();
            await toggle.tap();
            await expect(toggle).toHaveAttribute('aria-expanded', 'true');
            await expect(toolbar).toBeVisible();
            await expectControlsToFit(toolbar);
            await expect(toolbar.locator('select').first()).toHaveCSS('font-size', '16px');
            const check = toolbar.locator('.directory-check').last();
            await check.tap();
            await page.locator('.filter-panel .filter-done').tap();
            await expect(toggle).toHaveAttribute('aria-expanded', 'false');
            await expect(toolbar).toBeHidden();
            await expect(toggle).toContainText('(1)');
            await toggle.tap();
            await expect(check.locator('input')).toBeChecked();
            await toolbar.locator('button.directory-secondary').tap();
            await expect(check.locator('input')).not.toBeChecked();
            await page.locator('.filter-panel .filter-done').tap();
            await expect(toolbar).toBeHidden();
        }
        await page.setViewportSize({ width: 430, height: 844 });
        await expect(page.locator('.directory-card').first()).toBeVisible();
        await expectControlsToFit(page.locator('.directory-grid'));
        await page.setViewportSize({ width: 640, height: 320 });
        await page.locator('.reference-menu').tap();
        const language = page.locator('.mw-drawer button[lang]');
        await language.scrollIntoViewIfNeeded();
        await expect(language).toBeInViewport({ ratio: 0.95 });
        await language.tap();
        await expect(page.locator('html')).toHaveAttribute('lang', lang === 'ar' ? 'en' : 'ar');
    });
}

for (const [role, path] of [['owner', '/owner?view=inventory'], ['admin', '/admin?section=medicines']]) {
    test(`${role} pagination stays clear of the bottom navigation`, async ({ page }) => {
        await page.goto('/' + role + '?lang=en');
        await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
        await page.waitForURL(url => url.pathname === '/' + role);

        await page.goto(path + '&lang=en');
        for (const lang of ['en', 'ar']) {
            if (lang === 'ar') await page.getByRole('button', { name: 'العربية', exact: true }).tap();
            await expect(page.locator('html')).toHaveAttribute('lang', lang);
            const pager = page.locator('.owner-today-pagination');
            const shortcuts = page.locator('.management-dock');
            await expect(shortcuts).toBeVisible();
            await expectControlsToFit(pager);
            await expect(pager.getByRole('button', { name: lang === 'ar' ? 'التالي' : 'Next' })).toBeVisible();
            for (const width of [320, 390]) {
                await page.setViewportSize({ width, height: 640 });
                await expect.poll(async () => {
                    const bar = await shortcuts.boundingBox();
                    const controls = await pager.boundingBox();
                    return controls.y >= 0 && controls.y + controls.height <= bar.y + 1 && bar.y + bar.height <= 641;
                }).toBe(true);
            }
        }
    });
}

for (const lang of ['ar', 'en']) {
    test(`booking follows the active theme through review in ${lang}`, async ({ page }) => {
        await page.goto('/my-profile?lang=en');
        await page.getByLabel('Email address', { exact: true }).fill('playwright-customer@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).tap();
        await page.waitForURL(url => url.pathname === '/my-profile');
        await page.addInitScript(language => {
            localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify({ language, theme: 'dark' }));
        }, lang);
        await page.goto('/reserve?' + new URLSearchParams({ ...await demoListing(page), lang }));
        const summary = page.locator('.reservation-booking-summary');
        const quantity = page.locator('.reservation-line-quantity');
        const toggle = page.locator('.reference-desktop-preferences button[aria-pressed]');
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        await expect(quantity).toBeVisible();
        await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(23, 23, 23)');
        await expect(summary).toHaveCSS('background-color', 'rgb(37, 37, 37)');
        await expect(quantity).toHaveCSS('color', 'rgb(255, 255, 255)');
        await toggle.tap();
        await expect(summary).toHaveCSS('background-color', 'rgb(255, 255, 255)');
        await toggle.tap();
        await summary.locator('.primary').tap();
        const back = summary.locator('.secondary');
        await expect(back).toHaveCSS('background-color', 'rgb(37, 37, 37)');
        await back.tap();
        await expect(quantity).toBeVisible();
        await expectControlsToFit(summary);
    });
}
