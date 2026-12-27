import { expect, test } from 'playwright/test';

for (const language of ['ar', 'en']) {
    for (const theme of ['dark', 'light']) {
        for (const width of [360, 1440]) {
            test('medicine details and availability ' + [language, theme, width].join(' '), async ({ page }) => {
                await page.setViewportSize({ width, height: 840 });
                await page.addInitScript(settings => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)), { language, theme });
                await page.goto('/medicine-directory?lang=' + language);
                const medicine = page.locator('.directory-medicine-name').first();
                await medicine.click();
                const profile = page.locator('.reference-medicine-profile');
                await expect(profile.locator('h1')).toBeVisible();
                await expect(profile.locator('dd')).toHaveCount(4);
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                await expect(profile.locator('.profile-icon-actions .medicine-profile-control')).toHaveCount(0);
                expect(await profile.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
                if (language === 'ar') await expect(profile.locator('dl')).not.toContainText('per tablet');
                await expect(profile.getByRole('radio', { checked: true })).toHaveCount(1);
                await expect(profile.locator('.mw-copy-link')).toBeVisible();
                await expect(profile.locator('.profile-icon-actions .mw-heart')).toBeVisible();
                await page.goBack();
                await expect(medicine).toBeVisible();
                await medicine.click();
                await profile.locator('.medicine-profile-primary').first().click();
                await expect(profile).toHaveCount(0);
                await expect(page.locator('.reference-searched-pack, .search-matches, .reference-search-empty').first()).toBeVisible();
                const reopen = page.getByRole('button', { name: language === 'ar' ? 'العودة إلى تفاصيل الدواء' : 'Back to medicine details' });
                if (await reopen.isVisible()) {
                    await reopen.click();
                    await expect(profile.locator('h1')).toBeVisible();
                }
            });
        }
    }
}

test('switching packs updates details, links and availability without another catalog request', async ({ page }) => {
    let requests = 0;
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copiedLink = value; } } });
    });
    await page.route('**/medicines/catalog/*', route => {
        requests++;
        return route.fulfill({ json: { data: {
            name_en: 'Demo tablets', ingredients: [{ name_en: 'Demo ingredient' }],
            packs: [
                { id: 91001, pack_size: 24, pack_unit: 'tablet', strength_text: '500 mg', available: true },
                { id: 91002, pack_size: 48, pack_unit: 'tablet', strength_text: '250 mg', available: false, dispensing_class: 'prescription' },
            ],
        } } });
    });
    await page.goto('/medicine-directory?lang=en&catalog_item=91001');
    const profile = page.locator('.reference-medicine-profile');
    await profile.getByRole('radio', { name: /48 tablets/ }).check();
    await expect(profile.locator('dd').first()).toHaveText('250 mg');
    await expect(profile.locator('.profile-icon-actions .mw-heart')).toHaveAttribute('aria-label', /250 mg.*48 tablets/);
    await expect(profile).toContainText('Out of stock · Prescription only');
    await profile.locator('.mw-copy-link').click();
    expect(await page.evaluate(() => window.copiedLink)).toContain('catalog_item=91002');
    const query = page.waitForRequest(request => new URL(request.url()).searchParams.get('medicine_id') === '91002');
    await profile.locator('.medicine-profile-primary').click();
    await query;
    expect(requests).toBe(1);
});
