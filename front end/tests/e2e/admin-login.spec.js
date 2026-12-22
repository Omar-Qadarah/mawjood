import { expect, test } from 'playwright/test';

test('administrator sign-in and recovery stay separate from the public site', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin?lang=ar');
    await expect(page).toHaveURL(/\/admin\/login\?lang=ar$/);
    await expect(page.getByRole('heading', { name: 'دخول الإدارة' })).toBeVisible();
    await expect(page.locator('header, footer, a[href^="/signup"]')).toHaveCount(0);
    await expect(page.locator('.account-panel .account-banner')).toBeVisible();
    await expect(page.locator('.account-panel .account-content')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'English' }).click();
    await page.getByRole('button', { name: 'Dark mode' }).click();
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/admin\/forgot-password\?lang=en$/);
    await page.getByRole('link', { name: 'Back to sign in' }).click();
    await expect(page.locator('.admin-auth')).toHaveAttribute('data-theme', 'dark');
    await expect(page).toHaveURL(/\/admin\/login\?lang=en$/);
    await page.goto('/login?lang=en');
    await expect(page.getByRole('link', { name: 'Create account', exact: true })).toBeVisible();
    await expect(page.locator('.admin-auth')).toHaveCount(0);
});

test('admin sign-in returns to the requested section and sign-out returns to admin login', async ({ page }) => {
    await page.goto('/admin?lang=en&section=medicines');
    await page.getByLabel('Email address', { exact: true }).fill('playwright-admin@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Medicines', exact: true })).toBeVisible();
    await page.locator('.admin-account:visible').click();
    await page.locator('.admin-account-menu:visible button').last().click();
    await page.locator('dialog[open] button[type=submit]').click();
    await expect(page).toHaveURL(/\/admin\/login\?lang=en$/);
    await expect(page.getByRole('heading', { name: 'Admin sign in' })).toBeVisible();
});
