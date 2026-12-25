import { expect, test } from 'playwright/test';

const layouts = [
    { name: 'Desktop', width: 1440, height: 64, controlSize: 40 },
    { name: 'Tablet', width: 768, height: 60, controlSize: 40 },
    { name: 'Phone', width: 390, height: 60, controlSize: 44 },
];

for (const layout of layouts) {
    test.describe(layout.name, () => {
        test.use({ viewport: { width: layout.width, height: 850 }, hasTouch: layout.width <= 1050 });

        for (const language of ['ar', 'en']) for (const theme of ['light', 'dark']) {
            test(`customer home header in ${language} and ${theme}`, async ({ page }) => {
                await page.addInitScript(prefs => {
                    localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(prefs));
                }, { language, theme });
                await page.goto('/?lang=' + language);
                const header = page.getByRole('banner');
                const navigation = header.locator('.reference-navigation');
                const menu = header.locator('.reference-menu');
                const searchButton = header.locator('.reference-search-trigger');
                const account = header.locator('.reference-account-login');
                const compact = layout.width <= 1050;

                await expect(header).toHaveCSS('height', layout.height + 'px');
                await expect(header).toHaveAttribute('dir', language === 'ar' ? 'rtl' : 'ltr');
                if (layout.width <= 730) {
                    const dock = page.locator('.customer-dock');
                    const drawer = header.locator('.mw-drawer');
                    await expect(account).toBeHidden();
                    await expect(searchButton).toBeHidden();
                    await header.locator('.reference-desktop-preferences button[aria-pressed]').tap();
                    await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme === 'dark' ? 'light' : 'dark');
                    await menu.tap();
                    await expect(drawer).toBeVisible();
                    const next = language === 'ar' ? 'en' : 'ar';
                    await drawer.locator('button[lang="' + next + '"]').tap();
                    await expect(drawer).toBeHidden();
                    await expect(header).toHaveAttribute('dir', next === 'ar' ? 'rtl' : 'ltr');
                    await expect(dock.locator('a[href^="/login"]')).toHaveAttribute('href', '/login?lang=' + next);
                    await dock.locator('a[href^="/search"]').tap();
                    await expect(page).toHaveURL('/search?lang=' + next + '#medicine-query');
                    await expect(page.locator('#medicine-query')).toBeFocused();
                    return;
                }
                for (const control of [searchButton, header.locator('.reference-alert-trigger'), account]) {
                    await expect(control).toHaveCSS('width', layout.controlSize + 'px');
                    await expect(control).toHaveCSS('height', layout.controlSize + 'px');
                }
                const signInIcon = account.locator('svg');
                await expect(signInIcon).toHaveAttribute('aria-hidden', 'true');
                await expect(signInIcon).toHaveCSS('width', '18px');
                await expect(signInIcon).toHaveCSS('height', '18px');
                await expect(signInIcon).toHaveCSS('transform', language === 'ar' ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none');
                if (compact) {
                    await expect(navigation).toBeHidden();
                    await menu.tap();
                    await expect(menu).toHaveAttribute('aria-expanded', 'true');
                    await expect(navigation).toBeVisible();
                    await expect(navigation).toHaveCSS('transition-duration', '0.17s, 0.2s, 0s');
                } else {
                    await expect(menu).toBeHidden();
                }
                const preferences = header.locator(compact ? '.reference-mobile-preferences' : '.reference-desktop-preferences');
                const themeIcon = preferences.locator('.reference-theme-icon');
                await expect(themeIcon).toHaveText(theme === 'dark' ? '☼' : '☾');
                await themeIcon.locator('..').click();
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme === 'dark' ? 'light' : 'dark');
                await preferences.locator('.reference-language').click();
                await expect(header).toHaveAttribute('dir', language === 'ar' ? 'ltr' : 'rtl');
                if (compact) {
                    await expect(navigation).toBeVisible();
                    await page.mouse.click(2, 760);
                    await expect(navigation).toBeHidden();
                }
                await account.click();
                const dialog = header.getByRole('dialog');
                await expect(dialog).toBeVisible();
                await expect(dialog.getByRole('link')).toHaveAttribute('href', '/login?lang=' + (language === 'ar' ? 'en' : 'ar'));
                await page.keyboard.press('Escape');
                await expect(dialog).toBeHidden();
                await searchButton.click();
                await expect(page).toHaveURL(/\/search\?lang=(ar|en).*#medicine-query$/);
                await expect(page.locator('#medicine-query')).toBeFocused();
            });
        }
    });
}
