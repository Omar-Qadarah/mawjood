import { expect, test } from 'playwright/test';

test('customer links retain the document, history, language and focus anchors', async ({ page, baseURL }) => {
    const documents = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
        if (request.resourceType() === 'document') documents.push(request.url());
    });
    await page.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL).origin
        ? route.continue() : route.abort());

    await page.goto('/about?lang=en#contact');
    await expect(page.locator('#contact')).toBeInViewport();
    await page.locator('header a[href^="/pharmacy-directory"]').click();
    await expect(page).toHaveURL(/\/pharmacy-directory\?lang=en$/);
    await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();

    await page.goBack();
    await expect(page.locator('#contact')).toBeInViewport();
    await page.goForward();
    await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();
    await page.locator('.reference-search-trigger').click();
    await expect(page).toHaveURL(/#medicine-query$/);
    await expect(page.locator('#medicine-query')).toBeVisible();
    await expect(page.locator('.reference-header')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    expect(documents).toHaveLength(1);
    expect(errors).toEqual([]);
});

test('header search keeps the first result in view and lets filters scroll away', async ({ page }) => {
    await page.goto('/?lang=ar');
    await page.locator('.reference-search-trigger').click();
    await expect(page).toHaveURL(/#medicine-query$/);
    const field = page.locator('#medicine-query');
    await field.fill('Demo Paracetamol Tablets');
    await field.press('Enter');
    await expect(page.locator('.medicine-pharmacy').first()).toBeVisible();
    await expect(page.locator('.reference-search-band')).toHaveCSS('position', 'relative');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('reset links update when only the fragment changes', async ({ page }) => {
    const url = '/reset-password?lang=en';
    await page.goto(url);
    const invalid = page.getByText('The reset link is invalid or expired.');
    await expect(invalid).toBeVisible();

    await page.goto(url + '#email=customer%40example.test&token=fictional');
    await expect(page.locator('#account-password')).toBeVisible();
    await page.goBack();
    await expect(invalid).toBeVisible();
});

test('search draws the bundled map when external tiles are unavailable', async ({ page, baseURL }) => {
    await page.route(/^https?:\/\//, route => new URL(route.request().url()).origin === new URL(baseURL).origin
        ? route.continue() : route.abort());
    await page.goto('/search?lang=en&search=Demo%20Paracetamol%20Tablets');
    const map = page.locator('.medicine-map');
    await expect(map).toHaveAttribute('aria-busy', 'false', { timeout: 15000 });
    await map.getByLabel('Zoom out').click();
    await map.getByLabel('Zoom in').click();
});

test('lazy pages use document data once and refresh on subsequent visits', async ({ page }) => {
    const loads = [];
    page.on('request', request => {
        if (request.headers()['x-mawjood-page'] === '1') loads.push(new URL(request.url()).pathname);
    });

    await page.goto('/about?lang=en#contact');
    await expect(page.locator('#contact')).toBeInViewport();
    expect(loads).toEqual([]);

    await page.locator('header a[href^="/pharmacy-directory"]').click();
    await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();
    expect(loads).toEqual(['/pharmacy-directory']);

    await page.goBack();
    await expect(page.locator('#contact')).toBeInViewport();
    expect(loads).toEqual(['/pharmacy-directory', '/about']);
});

for (const lang of ['ar', 'en']) {
    test(`returning from search preserves the home URL in ${lang}`, async ({ page, baseURL }) => {
        const home = '/?lang=' + lang;
        await page.goto(home);
        const field = page.locator('.reference-hero-search').getByRole('combobox');
        await field.fill('Demo Paracetamol Tablets');
        await field.press('Enter');
        await expect(page.locator('.medicine-pharmacy').first()).toBeVisible();
        await page.goBack();
        await expect(field).toBeVisible();
        await expect(page).toHaveURL(baseURL + home);
    });
}
