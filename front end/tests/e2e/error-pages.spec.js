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
        await page.locator('#contact a').click();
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
