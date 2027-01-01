import { expect, test } from 'playwright/test';

for (const [device, width] of [['mobile', 390], ['tablet', 768], ['desktop', 1440]]) {
    const mobile = device === 'mobile';
    const touch = device !== 'desktop';
    for (const language of ['ar', 'en']) {
        for (const theme of ['light', 'dark']) {
            test(`guest favorites ${device} ${language} ${theme}`, async ({ browser, baseURL }) => {
                const context = await browser.newContext({
                    baseURL, serviceWorkers: 'block', colorScheme: theme, isMobile: mobile, hasTouch: touch,
                    viewport: { width, height: mobile ? 844 : 900 },
                });
                try {
                    await context.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
                    await context.addInitScript(prefs => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(prefs)), { language, theme });
                    const page = await context.newPage();
                    await page.goto('/?lang=' + language);
                    const shortcut = page.locator('a[href^="/favorites"]:visible');
                    await expect(shortcut).toHaveCount(1);
                    await expect(shortcut).toHaveAccessibleName(language === 'ar' ? /المفضلة/ : /Favorites/i);
                    await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                    await expect(page.locator('html')).toHaveAttribute('lang', language);
                    if (touch) await shortcut.tap();
                    else await shortcut.click();
                    await expect(page).toHaveURL(/\/favorites(?:\?|$)/);
                    await expect(page.locator('.mw-favorites-page h1')).toHaveText(language === 'ar' ? 'المفضلة' : 'Favorites');
                    for (const path of ['/medicine-directory', '/pharmacy-directory']) {
                        await page.goto(path + '?lang=' + language);
                        await expect(page.locator('.directory-result-head')).toBeVisible();
                        await expect(page.locator('.directory-result-head a[href^="/favorites"], header a[href^="/favorites"]')).toHaveCount(0);
                    }
                } finally {
                    await context.close();
                }
            });
        }
    }
}

