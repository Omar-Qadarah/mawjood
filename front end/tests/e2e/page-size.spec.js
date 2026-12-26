import { test, expect } from 'playwright/test';

const lists = {
    customer: ['/medicine-directory', '/pharmacy-directory'],
    admin: ['/admin?section=medicines', '/admin?section=pharmacies', '/admin?section=customers', '/admin?section=reservations'],
    owner: ['/owner?view=inventory', '/owner?view=my-pharmacies'],
};

for (const mobile of [false, true]) {
    test.describe(mobile ? 'mobile' : 'desktop', () => {
        test.use(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
        checkLists();
    });
}

function checkLists() {
    for (const [role, paths] of Object.entries(lists)) {
        test(role + ' keeps a separate page size per list on reload', async ({ page }) => {
            test.setTimeout(60000);
            if (role !== 'customer') {
                await page.goto('/' + role + '?lang=en');
                await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
                await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
                await page.getByRole('button', { name: 'Sign in', exact: true }).click();
                await page.waitForURL(url => url.pathname === '/' + role);
            }
            const select = page.locator('.directory-pagination select:visible').first();
            for (const [i, path] of paths.entries()) {
                await page.goto(path);
                const sizes = role === 'customer' ? ['24', '48'] : ['20', '50'];
                const value = sizes[i % 2];
                await select.selectOption(value);
                await expect(select).toHaveValue(value);
                await page.reload();
                await expect(select).toHaveValue(value);
            }
            await page.goto(paths[0]);
            await expect(select).toHaveValue(role === 'customer' ? '24' : '20');
        });
    }
}
