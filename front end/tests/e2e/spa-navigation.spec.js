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
    await page.locator('#contact a').click();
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
