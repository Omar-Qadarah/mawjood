import { expect, test } from 'playwright/test';

test('missing page keeps the selected language and returns home', async ({ page }) => {
    const response = await page.goto('/missing-page?lang=ar');
    expect(response.status()).toBe(404);
    await expect(page.getByRole('heading')).toContainText('الصفحة غير موجودة');
    await page.getByRole('link', { name: 'English' }).click();
    await expect(page.getByRole('heading')).toContainText('Page not found');
    await page.getByRole('link', { name: 'Back to home' }).click();
    await expect(page).toHaveURL(/\/?\?lang=en$/);
});

for (const [status, title] of [[403, 'Access restricted'], [404, 'Page not found'], [500, 'Something went wrong']]) {
    test('navigation renders ' + status + ' and allows recovery', async ({ page }) => {
        await page.goto('/about?lang=en#contact');
        await page.route('**/pharmacy-directory?lang=en', route =>
            route.fulfill({ status, body: 'private-message' }), { times: 1 });
        await page.getByRole('link', { name: 'Browse pharmacies', exact: true }).click();
        await expect(page.locator('.mw-error h1')).toContainText(title);
        await expect(page.locator('body')).not.toContainText('private-message');
        await expect(page.locator('.mw-error')).toHaveCSS('display', 'flex');
        await expect(page.locator('.mw-error-art')).toHaveCSS('color', 'rgb(16, 21, 18)');
        if (status === 500) {
            await page.getByRole('button', { name: 'Try again' }).click();
            await expect(page.locator('.pharmacy-directory-shell main')).toBeVisible();
        } else {
            await page.getByRole('link', { name: 'Back to home' }).click();
            await expect(page.locator('.reference-hero-search')).toBeVisible();
        }
    });
}

test.use({ serviceWorkers: 'block' });

for (const persistent of [false, true]) {
    test('missing home bundle ' + (persistent ? 'stops after one reload' : 'recovers on navigation'), async ({ page }) => {
        let documents = 0;
        let failures = 0;
        page.on('request', request => {
            if (request.isNavigationRequest() && new URL(request.url()).pathname === '/') documents++;
        });
        await page.route('**/build/assets/HomePage-*.js', route => {
            if (!persistent && documents) return route.continue();
            failures++;
            return route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing bundle' });
        });
        await page.goto('/about?lang=en');
        await expect(page.locator('#contact')).toBeAttached();
        await page.locator('.reference-brand').first().evaluate(link => link.click());
        await expect.poll(() => documents).toBe(1);
        if (persistent) {
            await expect(page.locator('.mw-error h1')).toContainText('Something went wrong');
            await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
        } else {
            await expect(page.locator('.reference-hero-search')).toBeVisible();
        }
        await expect(page).toHaveURL('/?lang=en');
        expect(failures).toBeGreaterThan(0);
        expect(documents).toBe(1);
    });
}
