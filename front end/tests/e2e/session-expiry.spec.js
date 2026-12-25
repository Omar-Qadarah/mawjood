import { expect, test } from 'playwright/test';

for (const [role, path] of [['customer', '/my-reservations'], ['owner', '/owner'], ['admin', '/admin']]) {
    test(`expired ${role} sessions lock private pages on the next live update`, async ({ page }) => {
        const login = role === 'admin' ? '/admin/login' : '/login';
        await page.goto(path + '?lang=en');
        await page.waitForURL(url => url.pathname === login);
        await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL(url => url.pathname === path);
        await expect(page.locator('h1').first()).toBeVisible();

        // End the server session outside the UI, after the first live refresh has settled.
        const tick = () => page.waitForResponse(response =>
            response.url().endsWith('/live-updates') && response.ok());
        await tick();
        await (await tick()).finished();
        const denied = page.waitForResponse(response =>
            response.url().endsWith('/live-updates') && response.status() === 401);
        const status = await page.evaluate(async () => {
            const token = document.cookie.split('; ').find(value => value.startsWith('XSRF-TOKEN='));
            const response = await fetch('/api/v1/auth/logout', {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token.slice(11)) },
            });
            return response.status;
        });
        expect(status).toBe(204);
        await denied;
        const lock = page.locator('dialog[data-session-lock]');
        await expect(lock).toBeVisible();
        await expect(lock.getByRole('link')).toHaveAttribute('href', new URL(login + '?lang=en', page.url()).href);
        await page.keyboard.press('Escape');
        await expect(lock).toBeVisible();
        await lock.getByRole('button', { name: 'Discard entries and reload' }).click();
        await page.waitForURL(url => url.pathname === login, { timeout: 10000 });
        await expect(page.locator('input[type=password]').first()).toBeVisible();
        await page.goBack();
        await expect(page).not.toHaveURL(url => url.pathname === path);
    });
}
