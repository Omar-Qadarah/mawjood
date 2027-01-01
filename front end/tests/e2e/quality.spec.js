import { test, expect } from 'playwright/test';
import { login } from './browserSessions.js';

test.beforeEach(async ({ page, baseURL }) => {
    await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
});

test('availability does not expose a disappearing return action', async ({ page }) => {
    await page.goto('/medicine-directory?lang=en');
    await page.locator('.directory-medicine-name').first().click();
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/api/v1/medicines/search?*', async route => {
        await gate;
        await route.continue();
    });
    const profile = page.locator('.reference-medicine-profile');
    try {
        await profile.locator('.medicine-profile-primary').first().click();
        await expect(page.locator('.reference-search-list[aria-busy=true]')).toBeVisible();
        expect(await page.getByRole('button', { name: 'Back to medicine details' }).count()).toBe(0);
    } finally { release(); }
    await expect(page.locator('.reference-search-list[aria-busy=false]')).toBeVisible();
    await page.getByRole('button', { name: /Choose another pack|Back to medicine details/ }).click();
    await expect(profile.locator('h1')).toBeVisible();
});

for (const [width, height, language] of [[390, 844, 'ar'], [1440, 900, 'en']]) {
    test(`booking count keeps filters and footer stable at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await login(page, 'customer');
        // The first response also authenticates the page. Delay only the sorted list.
        await page.goto('/my-reservations?lang=' + language);
        const list = page.locator('.booking-history > .customer-bookings-list').first();
        await expect(list).toHaveAttribute('aria-busy', 'false');
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/api/v1/reservations?*', async route => {
            await gate;
            // A full page keeps the footer off screen even when this spec runs first.
            const data = Array.from({ length: 12 }, (_, index) => ({
                id: index + 1, status: 'completed', created_at: '2026-01-01T12:00:00Z',
                pharmacy: 'Test pharmacy', pharmacy_ar: 'صيدلية الاختبار',
                items: [{ medicine_name_snapshot: 'Test medicine', medicine_name_ar: 'دواء الاختبار', quantity: 1 }],
                pricing: { currency: 'JOD', total: '2.100' },
            }));
            await route.fulfill({ json: { data, total: data.length, current_page: 1, last_page: 1 } });
        });
        let y;
        try {
            await page.locator('.booking-history select:has(option[value=oldest])').selectOption('oldest');
            await expect(list).toHaveAttribute('aria-busy', 'true');
            await page.evaluate(() => document.fonts.ready);
            y = (await list.boundingBox()).y;
        } finally { release(); }
        await expect(list).toHaveAttribute('aria-busy', 'false');
        await expect(list.locator('.booking-entry')).toHaveCount(12);
        expect(Math.abs((await list.boundingBox()).y - y)).toBeLessThan(2);
        await expect(page.locator('.reference-home-footer')).not.toBeInViewport();
    });
}

test('owner version bootstrap does not repeat completed reads', async ({ page }) => {
    await login(page, 'owner');
    // Finish the sign-in landing page before measuring the next navigation.
    await page.waitForLoadState('networkidle');
    const urls = [];
    page.on('response', response => {
        const url = new URL(response.url());
        if (response.ok() && /pharmacy-operations\/(pharmacies|reservations)$/.test(url.pathname)) urls.push(url.href);
    });
    const sync = page.waitForResponse(r => r.url().includes('/live-updates') && r.ok());
    await page.goto('/owner?view=reservations&lang=en');
    await sync;
    await page.waitForLoadState('networkidle');
    expect(urls.some(url => url.includes('/pharmacies'))).toBe(true);
    expect(urls.some(url => url.includes('/reservations'))).toBe(true);
    expect(urls.length).toBe(new Set(urls).size);
});

const screens = [390, 1440].flatMap(width =>
    ['ar', 'en'].flatMap(language => ['light', 'dark'].map(theme => ({ width, language, theme })))
);

async function portal(page, role, width, language, theme) {
    await page.setViewportSize({ width, height: 900 });
    await login(page, role);
    await page.evaluate(value => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(value)), { language, theme });
}

for (const { width, language, theme } of screens) {
    test('owner can customize and restore weekly hours without saving at ' + [width, language, theme].join(' '), async ({ page }) => {
        await portal(page, 'owner', width, language, theme);
        await page.goto('/owner?view=my-pharmacies&lang=' + language);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        await page.getByRole('button', { name: language === 'ar' ? 'إضافة صيدلية' : 'Add pharmacy', exact: true }).first().click();
        const hours = page.locator('.weekly-hours');
        const regular = hours.locator('.schedule-card').first();
        const toggle = regular.getByRole('switch');
        await expect(toggle).toBeVisible();
        if (await toggle.getAttribute('aria-checked') === 'true') await toggle.click();
        await toggle.click();
        await expect(regular.locator('.schedule-range')).toHaveCount(0);
        await toggle.click();
        await regular.locator('.schedule-add').click();
        const ranges = regular.locator('.schedule-range');
        await expect(ranges).toHaveCount(2);
        await ranges.last().locator(':scope > button').click();
        await expect(ranges).toHaveCount(1);

        const clock = regular.locator('.time-field-trigger').first();
        const wheel = page.locator('.time-wheel-dialog[open]');
        await clock.click();
        await wheel.locator('footer button').first().click();
        await expect(wheel).toHaveCount(0);
        await clock.click();
        await wheel.locator('.time-wheel-apply').click();
        await expect(wheel).toHaveCount(0);

        const day = regular.locator('.schedule-days button').first();
        await day.click();
        await expect(day).toHaveAttribute('aria-pressed', 'false');
        await day.click();
        await expect(day).toHaveAttribute('aria-pressed', 'true');
        const picker = hours.locator('.schedule-picker');
        await picker.locator('button[aria-expanded]').click();
        const customize = picker.locator('button').last();
        await expect(customize).toBeDisabled();
        await picker.locator('.schedule-days button').first().click();
        await customize.click();
        const exception = hours.locator('.schedule-grid .schedule-card').first();
        await exception.locator('.schedule-options button').nth(1).click();
        await expect(exception.locator('.schedule-range')).toHaveCount(0);
        await exception.locator('.schedule-head button').click();
        await expect(hours.locator('.schedule-grid .schedule-card')).toHaveCount(0);
        await hours.locator('.schedule-tabs button').last().click();
        await expect(hours.locator('.schedule-grid .schedule-card')).toHaveCount(7);
        await hours.locator('.schedule-tabs button').first().click();
        await expect(toggle).toBeVisible();
    });

    test('owner can inspect inventory editors and cancel without changing stock at ' + [width, language, theme].join(' '), async ({ page }) => {
        await portal(page, 'owner', width, language, theme);
        await page.goto('/owner?view=inventory&lang=' + language);
        await expect(page.locator('html')).toHaveAttribute('lang', language);
        await page.locator('[data-stock-id]').first().click();
        const facts = page.locator('.owner-stock-facts');
        await expect(facts).toBeVisible();
        const before = await facts.innerText();
        if (width > 1024) {
            const expand = page.locator('.owner-reservation-expand');
            await expand.click();
            await expect(expand).toHaveAttribute('aria-pressed', 'true');
            await expand.click();
            await expect(expand).toHaveAttribute('aria-pressed', 'false');
        }
        const controls = [
            '.owner-stock-status', '.owner-stock-media-actions button:first-child',
            '.owner-stock-heading .owner-today-primary', '.owner-stock-batches button',
        ];
        for (const selector of controls) {
            const buttons = page.locator(selector);
            await expect(buttons.first()).toBeVisible();
            const count = selector.includes('heading') ? 2 : 1;
            for (let i = 0; i < count; i++) {
                await buttons.nth(i).click();
                const modal = page.locator('.owner-stock-dialog[open]');
                await expect(modal).toBeVisible();
                await page.keyboard.press('Escape');
                await expect(facts).toHaveText(before, { useInnerText: true });
                await expect(modal).toHaveCount(0);
            }
        }
    });
    test('admin removes active reservation filters at ' + [width, language, theme].join(' '), async ({ page }) => {
        await portal(page, 'admin', width, language, theme);
        for (const query of ['has_service_fee=1', 'date_basis=completed', 'view=bookers', 'deadline=upcoming', 'customer_id=1']) {
            await page.goto('/admin?section=reservations&lang=' + language + '&' + query);
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            const scope = page.locator('.admin-reservation-scopes button');
            await expect(scope).toHaveCount(1);
            await scope.click();
            await expect(scope).toHaveCount(0);
            await expect.poll(() => new URL(page.url()).searchParams.has(query.split('=')[0])).toBe(false);
        }
    });

    test('admin retries interrupted detail requests at ' + [width, language, theme].join(' '), async ({ page }) => {
        await portal(page, 'admin', width, language, theme);
        const retry = page.getByRole('button', { name: language === 'ar' ? 'إعادة المحاولة' : 'Try again', exact: true });
        for (const [section, row, api] of [
            ['medicines', 'medicine', 'medicines'],
            ['pharmacies', 'pharmacy', 'pharmacies'],
            ['customers', 'customer', 'customers'],
            ['audit', 'activity', 'activity-log'],
        ]) {
            await page.goto('/admin?section=' + section + '&lang=' + language);
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            const path = new RegExp('/api/v1/admin/' + api + '/[0-9]+(?:\\?|$)');
            await page.route(path, route => route.fulfill({ status: 503, json: { message: 'Temporary interruption' } }), { times: 1 });
            await page.locator('.admin-' + row + '-row').first().click();
            await expect(retry).toBeVisible();
            // A visible button can still be covered by the four-second error toast.
            await expect(page.locator('.mw-toast[data-tone="error"]')).toBeVisible();
            await retry.scrollIntoViewIfNeeded();
            await expect.poll(() => retry.evaluate(button => {
                const { x, y, width, height } = button.getBoundingClientRect();
                return button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
            }), { timeout: 1200 }).toBe(true);
            const success = page.waitForResponse(response => path.test(response.url()) && response.ok());
            await retry.click();
            await success;
            await expect(retry).toHaveCount(0);
        }
    });
}

test.describe('touch navigation', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

    test('clear directory and medicine filters and return from map', async ({ page }) => {
        await page.goto('/pharmacy-directory?lang=en');
        await page.locator('.directory-filter-toggle').tap();
        const check = page.locator('dialog[open] .directory-check input');
        await check.check();
        await expect(check).toBeChecked();
        await page.locator('dialog[open] .directory-toolbar button.directory-secondary').filter({ hasText: 'Clear filters' }).tap();
        await expect(check).not.toBeChecked();

        await page.goto('/search?search=Demo&lang=en');
        await page.locator('.reference-query-form .filter-toggle').tap();
        const open = page.locator('dialog[open] .reference-search-check input').last();
        await open.check();
        await expect(open).toBeChecked();
        await page.locator('dialog[open] .reference-search-reset').tap();
        await expect(open).not.toBeChecked();
        await page.locator('dialog[open] .filter-done').tap();
        const map = page.locator('.reference-mobile-map-toggle[aria-expanded]');
        await map.tap();
        await expect(map).toHaveAttribute('aria-expanded', 'true');
        await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
        await page.getByRole('button', { name: 'Zoom out', exact: true }).tap();
        await map.tap();
        await expect(map).toHaveAttribute('aria-expanded', 'false');
    });

    for (const role of ['owner', 'admin']) {
        test(role + ' opens global search from the mobile drawer', async ({ page }) => {
            await login(page, role);
            const dock = page.locator('.management-dock');
            await dock.locator('[data-destination="more"]').tap();
            const drawer = page.locator('.management-more[open]');
            await drawer.getByRole('button', { name: 'Global search' }).tap();
            const search = page.locator('.owner-toolbar-dialog[open]');
            await expect(search.getByRole('searchbox')).toBeVisible();
            await search.locator('header button').tap();
            await expect(search).toHaveCount(0);
            if (role === 'owner') {
                await dock.locator('[data-destination="add"]').tap();
                await expect(page.locator('.owner-stock-dialog[open]')).toBeVisible();
            } else {
                await dock.locator('[data-destination="search"]').tap();
                await expect(search.getByRole('searchbox')).toBeVisible();
            }
        });
    }
});

for (const language of ['ar', 'en']) {
    test('pharmacy location search discards old results in ' + language, async ({ page }) => {
        const ar = language === 'ar';
        await portal(page, 'owner', ar ? 390 : 1440, language, ar ? 'dark' : 'light');
        await page.goto('/owner?view=my-pharmacies&lang=' + language);
        await page.getByRole('button', { name: ar ? 'إضافة صيدلية' : 'Add pharmacy', exact: true }).first().click();
        const picker = page.locator('.managed-location-picker');
        const field = picker.getByRole('searchbox');
        const options = picker.locator('.managed-place-results button');
        await field.fill(ar ? 'عمان' : 'Amman');
        await field.press('Enter');
        await expect(options.first()).toBeVisible();
        await field.fill(ar ? 'اربد' : 'Irbid');
        await expect(options).toHaveCount(0);
        await picker.locator('.managed-place-search button').click();
        await options.first().click();
        await expect(page.locator('select[name=governorate]:visible')).toHaveValue('Irbid');
        await expect(options).toHaveCount(0);
    });
}


// Measure the rendered sRGB pair, including the translucent badge over the selected day.
async function textContrast(element, pseudo = '') {
    return element.evaluate((node, pseudo) => {
        const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        function rgba(value) {
            canvas.clearRect(0, 0, 1, 1);
            canvas.fillStyle = value;
            canvas.fillRect(0, 0, 1, 1);
            return Array.from(canvas.getImageData(0, 0, 1, 1).data);
        }
        const mix = (a, b) => b.map((channel, i) => channel + (a[i] - channel) * a[3] / 255);
        const layers = [];
        for (let el = node; el; el = el.parentElement) {
            const style = getComputedStyle(el);
            if (style.backgroundImage !== 'none') {
                // Owner hover uses a single translucent tint fading to transparent.
                const stops = style.backgroundImage.match(/rgba?\([^)]+\)/g);
                if (!style.backgroundImage.startsWith('linear-gradient(') || !stops?.length) {
                    throw new Error('Unsupported contrast background');
                }
                layers.push(stops.map(rgba));
            }
            const color = rgba(style.backgroundColor);
            layers.push([color]);
            if (color[3] === 255) break;
        }
        const papers = layers.reduceRight((bases, stops) => bases.flatMap(base => stops.map(stop => mix(stop, base))), [[255, 255, 255]]);
        const text = getComputedStyle(node, pseudo);
        const ink = rgba(text.color);
        ink[3] *= Number(text.opacity) * (pseudo ? Number(getComputedStyle(node).opacity) : 1);
        function luminance(rgb) {
            const [r, g, b] = rgb.map(c => c / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
            return .2126 * r + .7152 * g + .0722 * b;
        }
        return Math.min(...papers.map(paper => {
            const a = luminance(paper);
            const b = luminance(mix(ink, paper));
            return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        }));
    }, pseudo);
}

async function checkContrast(page, target, text, pseudo) {
    await expect(text).toBeVisible();
    await page.mouse.move(0, 0);
    await expect.poll(() => textContrast(text, pseudo)).toBeGreaterThanOrEqual(4.5);
    const normal = await textContrast(text, pseudo);
    await target.hover();
    await expect.poll(() => target.evaluate(el => el.matches(':hover'))).toBe(true);
    await target.evaluate(el => Promise.all(el.getAnimations({ subtree: true })
        .filter(animation => animation instanceof CSSTransition).map(animation => animation.finished)));
    const hovered = await textContrast(text, pseudo);
    console.log(target.toString(), normal.toFixed(2), hovered.toFixed(2));
    expect(hovered).toBeGreaterThanOrEqual(4.5);
}

for (const theme of ['light', 'dark']) for (const language of ['ar', 'en']) {
    test('inventory and schedule contrast ' + language + ' ' + theme, async ({ page }) => {
        const width = language === 'ar' ? 390 : 1440;
        await portal(page, 'owner', width, language, theme);
        await page.goto('/owner?view=today&lang=' + language);
        await expect(page.locator('.owner-layout').first()).toHaveAttribute('data-theme', theme);
        const today = page.locator('.agenda-days button[aria-pressed=true]').first();
        await checkContrast(page, today, today.locator('small'));
        await page.goto('/owner?view=inventory&lang=' + language);
        const sort = page.locator('.owner-today-columns button:visible').filter({ has: page.locator('span[aria-hidden]') }).first();
        await checkContrast(page, sort, sort.locator('span[aria-hidden]').first());
    });
    test('pharmacy and prescription contrast ' + language + ' ' + theme, async ({ page }) => {
        const width = language === 'ar' ? 390 : 1440;
        await portal(page, 'customer', width, language, theme);
        await page.goto('/read-prescription?lang=' + language);
        const manual = page.locator('.prescription-scan-controls .text-button');
        await checkContrast(page, manual, manual);
        await page.goto('/pharmacy-directory?lang=' + language);
        await page.locator('a.pharmacy-directory-open').first().click();
        await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
        const field = page.locator('.pharmacy-inventory-search input[type=search]');
        await checkContrast(page, field, field, '::placeholder');
    });
}

