import { test, expect } from 'playwright/test';
import { readFileSync } from 'node:fs';

const [entry] = JSON.parse(readFileSync(new URL('../../../backend/database/seeders/data/medicine_guides.json', import.meta.url)));
for (const width of [390, 1366]) {
    test.describe('Medicine shelves ' + width, () => {
        test.use({ isMobile: width < 500, hasTouch: width < 500, viewport: { width, height: 844 } });
        for (const language of ['ar', 'en']) for (const theme of ['dark', 'light']) {
            test(language + ' ' + theme, async ({ page }) => {
                await page.addInitScript(settings => {
                    localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings));
                    sessionStorage.setItem('mawjood.viewed.guest', JSON.stringify(Array.from({length: 6}, (_, i) =>
                        ({ type: 'medicine', id: String(i + 10), name: 'Test medicine ' + i }))));
                }, { language, theme });
                const pack = { ...entry.match, id: 901, name_ar: 'بانادول إكسترا أقراص', generic_name_ar: 'باراسيتامول، كافيين',
                    photo_url: '/images/test-pack.jpg', dispensing_class: 'otc', available: true, official_price: '2.180', guide: entry.content };
                await page.route('**/images/test-pack.jpg', route => process.env.MW_TEST_PHOTO
                    ? route.fulfill({ path: process.env.MW_TEST_PHOTO })
                    : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="150" height="200" fill="#008757"/></svg>' }));
                await page.route('**/medicines/catalog/901', route => route.fulfill({ json: { data: { ...pack, ingredients: [], packs: [pack] } } }));
                await page.route('**/medicines/related/901', route => route.fulfill({ json: { data: Array.from({ length: 7 }, (_, i) =>
                    ({ id: 200 + i, name_en: 'Demo ' + i, name_ar: 'دواء تجريبي ' + i, pack_size: 24, pack_unit: 'tablet' })) } }));
                await page.goto('/medicine-directory?catalog_item=901&lang=' + language);
                const profile = page.locator('.reference-medicine-profile');
                await expect(profile.locator('h1')).toBeVisible();
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
                await expect(profile.locator('.medicine-profile-art img')).toBeVisible();
                if (process.env.MW_TEST_PHOTO) await page.screenshot({ path: process.env.TEMP + '/med-' + [width, language, theme].join('-') + '.png' });
                const guide = profile.locator('.med-guide');
                await guide.locator('summary').last().click();
                await expect(guide.getByText(entry.content.uses[language])).toBeVisible();
                for (const index of [1, 2, 3]) {
                    await guide.locator('button').nth(index).click();
                    await expect(guide.locator('details[open]')).toHaveCount(1);
                    if (index === 3) await expect(guide.locator('a').first()).toHaveAttribute('href', entry.content.source);
                    else await expect(guide.getByText(entry.content[index === 1 ? 'directions' : 'warning'][language])).toBeVisible();
                }
                const shelves = profile.locator('.med-shelf');
                for (const index of [0, 1]) {
                    const shelf = shelves.nth(index);
                    await shelf.scrollIntoViewIfNeeded();
                    await expect(shelf.locator('article')).toHaveCount(4);
                    const grid = await shelf.locator('.med-grid').evaluate(el => getComputedStyle(el).gridTemplateColumns);
                    expect(grid.split(' ').length).toBe(width < 500 ? 2 : 4);
                    await shelf.locator('button[aria-expanded=false]').click();
                    await expect(shelf.locator('article')).toHaveCount(index ? 6 : 7);
                    await expect(shelves.nth(1 - index).locator('article')).toHaveCount(4);
                    expect(await profile.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
                    await shelf.locator('button[aria-expanded=true]').click();
                    await expect(shelf.locator('article')).toHaveCount(4);
                }
            });
        }
    });
}
