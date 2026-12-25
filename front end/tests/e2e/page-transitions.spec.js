import { expect, test } from 'playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
    await page.route('**/*', route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    await page.addInitScript(() => {
        window.entries = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
            const animation = animate.apply(this, args);
            if (animation.id === 'mawjood-page-enter') window.entries.push(this.tagName);
            return animation;
        };
    });
});

test('page transitions preserve the document, history anchors and motion preference', async ({ page }) => {
    await page.goto('/about?lang=en#contact');
    const entries = () => page.evaluate(() => window.entries);
    await expect(page.locator('#contact')).toBeInViewport();
    expect(await entries()).toEqual([]);
    await page.locator('header a[href^="/pharmacy-directory"]').click();
    await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();
    expect(await entries()).toEqual(['MAIN']);
    await page.goBack();
    await expect(page.locator('#contact')).toBeInViewport();
    expect(await entries()).toEqual(['MAIN', 'MAIN']);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goForward();
    await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();
    expect(await entries()).toEqual(['MAIN', 'MAIN']);
});

for (const [role, section] of [['admin', 'Medicines'], ['owner', 'Inventory']]) {
    test(role + ' animates the workspace when the section changes', async ({ page }) => {
        await page.goto('/' + role);
        await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL(url => url.pathname === '/' + role);
        await page.locator('nav').getByText(section, { exact: true }).first().click();
        await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
        expect(await page.evaluate(() => window.entries)).toEqual(['MAIN']);
    });
}
