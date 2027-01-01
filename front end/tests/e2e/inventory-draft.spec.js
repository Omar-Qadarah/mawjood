import { test, expect } from 'playwright/test';

for (const mobile of [false, true]) {
    test(`inventory waits for an explicit add action with a saved draft (${mobile ? 'mobile' : 'desktop'})`, async ({ page }) => {
        test.setTimeout(process.env.MAWJOOD_E2E_LOCAL_AI === '1' ? 120000 : 45000);
        await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
        await page.goto('/owner?lang=en');
        await page.getByLabel('Email address', { exact: true }).fill('playwright-owner@example.test');
        await page.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await page.waitForURL(url => url.pathname === '/owner');
        await page.goto('/owner?view=dashboard&lang=en');
        const inventory = page.locator('nav:visible').getByText('Inventory', { exact: true }).filter({ visible: true }).first();
        await expect(inventory).toBeVisible();
        await page.evaluate(() => {
            const key = 'mawjood.stock-input.' + window.mawjood.settings.accountId + '.create';
            localStorage.setItem(key, JSON.stringify({
                kind: 'create', snapshot: '[null,null,null,null,null]', code: 'DRAFT-42',
            }));
        });
        await inventory.click();
        const form = page.locator('dialog.owner-stock-dialog[open]');
        await expect(page.locator('.owner-today-pagination')).toBeVisible();
        await expect(form).toHaveCount(0);
        const add = mobile ? page.getByRole('button', { name: 'Add medicine', exact: true }) : page.locator('.owner-stock-add');
        await add.click();
        await expect(form.locator('[name="code"]')).toHaveValue('DRAFT-42');
        await form.getByRole('button', { name: 'Close', exact: true }).click();
        await expect(form).toHaveCount(0);
        await page.reload();
        await expect(page.locator('.owner-today-pagination')).toBeVisible();
        await expect(page.getByText('Demo Paracetamol Tablets', { exact: true }).first()).toBeVisible();
        await expect(form).toHaveCount(0);
        await add.click();
        await expect(form.locator('[name="code"]')).toHaveValue('DRAFT-42');
        const pharmacy = form.locator('select').first();
        await pharmacy.selectOption({ index: 1 });
        const search = form.getByRole('searchbox');
        const smart = form.getByRole('button', { name: 'Smart search' });
        await search.clear();
        await form.getByRole('button', { name: 'Search options' }).click();
        await smart.click();
        await expect(form.getByText('Enter a medicine name first.')).toBeVisible();
        await search.fill('بانادول');
        const useLocalModel = process.env.MAWJOOD_E2E_LOCAL_AI === '1';
        if (!useLocalModel) {
            await page.route('**/medicines/smart-search', route => route.fulfill({ json: { suggested_term: 'Panadol' } }));
        }
        const request = page.waitForRequest('**/medicines/smart-search');
        const response = page.waitForResponse('**/medicines/smart-search', { timeout: 95000 });
        await form.getByRole('button', { name: 'Search options' }).click();
        await smart.click();
        expect((await request).postDataJSON().search).toBe('بانادول');
        const result = await response;
        expect(result.status()).toBe(200);
        const { suggested_term } = await result.json();
        expect(['Panadol', 'بانادول']).toContain(suggested_term);
        await expect(search).toHaveValue(suggested_term);
        const medicine = form.locator('[name="medicine"]');
        await expect(medicine.locator('option')).toHaveCount(2);
        await expect(medicine).toContainText('Panadol Tablet');
        await medicine.selectOption({ index: 1 });
        await search.fill('zz-unlisted-pack');
        await expect(medicine).toHaveValue('');
        await expect(form.locator('[name="code"]')).toHaveValue('DRAFT-42');
        await expect(form.locator('.inventory-search-result')).toContainText('No matching packs');
        await form.getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(form).toHaveCount(0);
    });
}
