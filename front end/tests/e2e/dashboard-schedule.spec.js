import { expect, test } from 'playwright/test';
async function pull(page, locator, dy, mobile) {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
    if (mobile) {
        const cdp = await page.context().newCDPSession(page);
        try {
            for (const [type, offset] of [
                ['touchStart', 0],
                ['touchMove', dy / 2],
                ['touchMove', dy],
                ['touchEnd', dy],
            ]) {
                // Space the gesture over multiple frames so Chrome does not interpret it as a fling.
                await page.evaluate(
                    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
                );
                await cdp.send('Input.dispatchTouchEvent', {
                    type,
                    touchPoints: type === 'touchEnd' ? [] : [{ x, y: y + offset }],
                });
            }
        } finally {
            await cdp.detach();
        }
    } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y + dy, { steps: 6 });
        await page.mouse.up();
    }
}
const matrix = process.env.MAWJOOD_DASHBOARD_MATRIX === '1';
const variants = matrix
    ? [true, false].flatMap((mobile) =>
          ['ar', 'en'].flatMap((language) => ['light', 'dark'].map((theme) => ({ mobile, language, theme }))),
      )
    : [
          { mobile: true, language: 'ar', theme: 'dark' },
          { mobile: false, language: 'en', theme: 'light' },
      ];

for (const role of ['owner', 'admin']) {
    for (const { mobile, language, theme } of variants) {
        const admin = role === 'admin',
            ar = language === 'ar';
        const device = mobile ? 'phone' : 'desktop';
        test(`${role} ${device} ${language} ${theme} dashboard and schedule`, async ({ browser, baseURL }) => {
            test.setTimeout(90000);
            const ctx = await browser.newContext({
                baseURL,
                viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
                hasTouch: mobile,
                isMobile: mobile,
                serviceWorkers: 'block',
            });
            try {
                await ctx.route('**/*', (r) =>
                    r
                        .request()
                        .url()
                        .startsWith(baseURL + '/')
                        ? r.continue()
                        : r.abort(),
                );
                const p = await ctx.newPage(),
                    l = (s) => p.locator(s),
                    click = (el) => (mobile ? el.tap() : el.click()),
                    button = (a, e) => p.getByRole('button', { name: ar ? a : e, exact: true }).first();
                const errors = [];
                p.on('pageerror', (e) => errors.push(e.message));
                p.setDefaultTimeout(9000);
                const url = '/' + role + '?lang=' + language + '&' + (admin ? 'section' : 'view') + '=';
                await p.goto('/' + role + '?lang=en');
                await p
                    .getByLabel('Email address', { exact: true })
                    .fill(
                        !admin && process.env.MAWJOOD_DASHBOARD_FIXTURES === '1'
                            ? 'demo.owner.20261206@mawjood.example.test'
                            : 'playwright-' + role + '@example.test',
                    );
                await p.getByLabel('Password', { exact: true }).fill('Playwright-test1!');
                await p.getByRole('button', { name: 'Sign in', exact: true }).click();
                await p.waitForURL((u) => u.pathname === '/' + role);
                const root = l(admin ? '.admin-root' : '.owner-layout').first();
                await root.waitFor();
                await p.evaluate((v) => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(v)), {
                    language,
                    theme,
                });
                await p.goto(url + 'dashboard');
                await expect(l('html')).toHaveAttribute('lang', language);
                await expect(root).toHaveAttribute('data-theme', theme);
                const sales = l('[data-card="salesTotal"] .dashboard-amount');
                await expect(sales).toBeVisible();
                const amount = async (el = sales) =>
                    Number(
                        (await el.innerText())
                            .replace(/[٠-٩]/g, (n) => '٠١٢٣٤٥٦٧٨٩'.indexOf(n))
                            .replace(/[٬,]/g, '')
                            .replace('٫', '.'),
                    );
                const total = await amount();
                expect(Number.isFinite(total)).toBeTruthy();
                const fixtures = process.env.MAWJOOD_DASHBOARD_FIXTURES === '1';
                if (fixtures) expect(total).toBeGreaterThan(0);
                const idle = async () => {
                    await expect(l('.owner-dashboard[aria-busy=true],.overview-board[aria-busy=true]')).toHaveCount(0);
                    await expect(sales).toBeVisible();
                };

                const period = l('.dashboard-period select.overview-period');
                for (const v of ['all', admin ? '30' : '14', '7']) {
                    await period.selectOption(v);
                    await expect(period).toHaveValue(v);
                    await idle();
                }
                await click(button('تعديل البطاقات', 'Edit cards'));
                const first = l('[data-card-shell="salesTotal"]'),
                    last = l('[data-card-shell="upNext"]');
                if (mobile)
                    await expect
                        .poll(() =>
                            first.locator('.overview-metric').evaluate((el) => el.scrollHeight - el.clientHeight),
                        )
                        .toBeLessThanOrEqual(1);
                await click(first.locator('.overview-card-tools button').last());
                await expect(first).toHaveCount(0);
                await click(button('تراجع', 'Undo'));
                await expect(first).toBeVisible();
                await click(button('إعادة', 'Redo'));
                await expect(first).toHaveCount(0);
                await click(button('إظهار بطاقة', 'Show card'));
                await click(l('[data-card-picker-list] button').last());
                await expect(first).toBeVisible();
                const height = () => last.evaluate((el) => el.offsetHeight);
                const before = await height();
                await pull(p, last.locator('[data-resize=bottom]'), 70, mobile);
                await expect.poll(height).toBeGreaterThan(before + 25);
                const top = () => last.evaluate((el) => el.offsetTop);
                const y = await top();
                await pull(p, last.locator('[data-card-drag]'), 70, mobile);
                await expect.poll(top).toBeGreaterThan(y + 25);
                const auto = button('ترتيب تلقائي', 'Auto arrange');
                await expect(last).not.toHaveAttribute('data-dragging', 'true');
                await auto.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
                await p.evaluate(
                    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
                );
                await click(auto);
                await expect.poll(top).toBeLessThan(y + 25);
                await click(button('تم', 'Done'));
                const chart = l('[data-card=financial] select').first();
                await chart.scrollIntoViewIfNeeded();
                for (const type of ['area', 'bar']) {
                    await chart.selectOption(type);
                    await expect(l('.dashboard-finance .overview-chart')).toBeVisible();
                }
                await p.reload();
                await expect(chart).toHaveValue('bar');
                await expect.poll(height).toBeGreaterThan(before + 25);
                await click(button('تعديل البطاقات', 'Edit cards'));
                await click(button('الترتيب الافتراضي', 'Reset layout'));
                await click(button('تم', 'Done'));
                await expect(chart).toHaveValue('line');
                await l('[data-card-shell=jordanMap]').scrollIntoViewIfNeeded();
                const zoom = l('.overview-map-controls button');
                await click(zoom.first());
                await expect(zoom.nth(1)).toBeEnabled();
                await click(zoom.last());
                await expect(zoom.nth(1)).toBeDisabled();
                const region = l('.overview-map-summary select');
                await region.selectOption('JO.AM');
                await expect(region).toHaveValue('JO.AM');
                await idle();
                if (!admin && fixtures) {
                    const scope = l(
                        mobile ? '.dashboard-mobile-scope select' : '.owner-sidebar-scope select:visible',
                    ).first();
                    await expect(scope.locator('option')).toHaveCount(5);
                    let sum = 0;
                    for (const index of [2, 1, 3, 4]) {
                        await scope.selectOption({ index });
                        await idle();
                        await expect(region).toHaveValue('');
                        sum += await amount();
                    }
                    expect(sum).toBeCloseTo(total, 3);
                    await scope.selectOption('');
                    await idle();
                }
                await region.selectOption('');
                await idle();
                await expect.poll(() => amount()).toBe(total);

                if (admin) {
                    await l('.admin-map-mode').selectOption('revenue');
                    await l('.admin-map-mode').selectOption('overview');
                }
                if (theme === 'dark') {
                    const endpoint = admin ? '**/admin/dashboard/summary*' : '**/pharmacy-operations/overview*';
                    await p.route(endpoint, (r) => r.fulfill({ status: 503, json: { message: 'Unavailable' } }));
                    await period.selectOption('all');
                    const retry = l('.dashboard-notice button');
                    await expect(retry).toBeVisible();
                    await p.unroute(endpoint);
                    await click(retry);
                    await expect(retry).toHaveCount(0);
                    await idle();
                }
                await click(l('button[data-card=pending]'));
                if (admin) await expect.poll(() => new URL(p.url()).searchParams.get('section')).toBe('requests');
                else await expect(l('.owner-today-tabs button').last()).toHaveAttribute('aria-pressed', 'true');
                await p.goto(url + 'today');
                const view = l('.schedule-period select');
                await view.selectOption('week');
                const days = l('.agenda-days button');
                await expect(days).toHaveCount(7);
                const count = (txt) => Number(txt.replace(/[٠-٩]/g, (n) => '٠١٢٣٤٥٦٧٨٩'.indexOf(n)));
                const checkDay = async () => {
                    const displayed = await l('.agenda-summary dd').allTextContents();
                    expect(displayed).toHaveLength(4);
                    expect(displayed.map(count).reduce((x, y) => x + y, 0)).toBe(
                        count(await l('.agenda-days [aria-pressed=true] small').innerText()),
                    );
                };
                await checkDay();
                await click(l('.agenda-days button:not([aria-current])').first());
                await expect(l('.agenda-summary button')).toBeVisible();
                await checkDay();
                await click(l('.agenda-summary button'));
                await expect(l('.agenda-days [aria-current]')).toHaveAttribute('aria-pressed', 'true');
                await view.selectOption('today');
                await expect(view).toHaveValue('today');
                if (!admin) {
                    for (const index of [1, 0]) {
                        const tab = l('.owner-today-tabs button').nth(index);
                        await click(tab);
                        await expect(tab).toHaveAttribute('aria-pressed', 'true');
                    }
                }
                await view.selectOption('week');
                await expect(days).toHaveCount(7);
                expect(
                    await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
                ).toBeLessThanOrEqual(1);
                expect(errors).toEqual([]);
            } finally {
                await ctx.close();
            }
        });
    }
}
