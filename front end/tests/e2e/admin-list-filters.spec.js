import { expect, test } from 'playwright/test';
import { browserSessions, deviceVariants } from './browserSessions.js';

for (const variant of deviceVariants(process.env.MAWJOOD_NAV_MATRIX)) {
    const { mobile, lang, theme } = variant;
    test(`admin list filters ${mobile ? 'mobile' : 'desktop'} ${lang} ${theme}`, async ({ browser, baseURL }) => {
        test.setTimeout(90000);
        const { session, visit, close } = browserSessions(browser, baseURL, variant);
        try {
            const page = await session('admin', '/admin');
            for (const section of ['customers', 'insurance', 'audit', 'reservations', 'medicines']) {
                await test.step(section, async () => {
                    await visit(page, '/admin?section=' + section);
                    const field = page.locator('.admin-review-search input[type=search]:visible');
                    await expect(field).toHaveCount(1);
                    const add = { customers: '.admin-customer-add', insurance: '.admin-insurance-add', medicines: '.admin-medicine-add' }[section];
                    if (add) {
                        await page.locator(add).click();
                        const dialog = page.locator('dialog.admin-dialog[open]');
                        await expect(dialog).toBeVisible();
                        await dialog.locator('header button').first().click();
                        await expect(dialog).toHaveCount(0);
                    }
                    if (['customers', 'medicines', 'audit'].includes(section)) {
                        const row = page.locator('button.admin-review-row').first();
                        await expect(row).toBeVisible();
                        await row.click();
                        await expect(page).toHaveURL(url => url.searchParams.has('id'));
                        await page.locator('.admin-review-detail-controls button').last().click();
                        await expect(page).toHaveURL(url => !url.searchParams.has('id'));
                        await expect(row).toBeFocused();
                    }
                    await field.fill('partial');
                    await field.fill('  no-match-91827  ');
                    await expect(page).toHaveURL(url => url.searchParams.get('search') === 'no-match-91827');
                    await expect(field).toHaveValue('no-match-91827');
                    const clear = page.getByRole('button', {
                        name: lang === 'ar' ? 'مسح البحث وعوامل التصفية' : 'Clear search and filters', exact: true,
                    });
                    await clear.click();
                    await expect(field).toHaveValue('');
                    await expect(page).toHaveURL(url => !url.searchParams.has('search'));
                    await checkSorting(page);
                    await field.fill('temporary');
                    await expect(page).toHaveURL(url => url.searchParams.get('search') === 'temporary');
                    await field.clear();
                    await expect(page).toHaveURL(url => !url.searchParams.has('search'));
                    await expect(field).toHaveValue('');
                });
            }
            await visit(page, '/admin?section=pharmacies');
            await checkSorting(page);
        } finally {
            await close();
        }
    });
}

async function checkSorting(page) {
    const column = page.locator('.owner-today-columns button:visible').first();
    const key = await column.getAttribute('data-column');
    for (const [direction, order] of [['asc', '1'], ['desc', '-1'], [null, '0']]) {
        await column.click();
        await expect(column).toHaveAttribute('data-order', order);
        await expect(page).toHaveURL(url => url.searchParams.get('direction') === direction
            && url.searchParams.get('sort') === (direction ? key : null));
    }
}
