import { demoListing } from './demoListing.js';
import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

const password = 'Playwright-test1!';
const medicine = 'Demo Paracetamol Tablets';
const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=', 'base64');

// Keep external traffic off the network without intercepting the service worker's
// navigation requests. Request interception folds the logout 303 into the final 200.
test.use({ proxy: { server: 'http://127.0.0.1:1', bypass: '127.0.0.1,localhost' } });

async function signIn(page, role) {
    await page.getByLabel('Email address', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test.describe('Mobile browser', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

    test('guest menu links work at phone width and language switching keeps the page', async ({ page }) => {
        await page.goto('/?lang=en');
        const header = page.getByRole('banner');
        const main = page.getByRole('dialog', { name: 'Menu', exact: true });
        await expect(main).toBeHidden();
        await header.getByLabel('Main menu').tap();
        await expect(main).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(main).toBeHidden();
        await expect(page.getByRole('navigation', { name: 'Quick navigation' }).getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
        await header.getByLabel('Main menu').tap();
        await main.getByRole('link', { name: 'Pharmacies', exact: true }).tap();
        await expect(page).toHaveURL(/\/pharmacy-directory\?lang=en$/);
        await expect(main).toBeHidden();

        await header.getByLabel('Main menu').tap();
        await main.getByRole('button', { name: 'العربية' }).tap();
        await expect(page).toHaveURL(/\/pharmacy-directory\?lang=ar$/);
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await header.getByLabel('القائمة الرئيسية').tap();
        const current = page.getByRole('dialog', { name: 'القائمة', exact: true });
        await expect(current.getByRole('link', { name: 'دليل الصيدليات', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
            .toBeLessThanOrEqual(1);
    });

    test('customer can leave the drawer, open profile settings and sign out securely', async ({ page }) => {
        await page.goto('/my-reservations?lang=en');
        await expect(page).toHaveURL(/\/login$/);
        await signIn(page, 'customer');
        await expect(page).toHaveURL(/\/my-reservations\?lang=en$/);

        const header = page.getByRole('banner');
        const drawer = page.getByRole('dialog', { name: 'Menu', exact: true });
        const account = page.getByRole('main');
        await header.getByLabel('Main menu').tap();
        await expect(drawer).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(drawer).toBeHidden();
        await page.getByRole('navigation', { name: 'Quick navigation' }).getByRole('link', { name: 'Profile' }).tap();
        await page.getByRole('link', { name: 'Account settings' }).tap();
        await expect(page).toHaveURL(/\/my-profile\?lang=en&section=settings$/);
        await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
        await account.locator('.profile-mobile-back').tap();
        await expect(page).toHaveURL(/\/my-profile\?lang=en$/);
        const logout = page.waitForResponse(response =>
            new URL(response.url()).pathname === '/logout' && response.request().method() === 'POST');
        await account.getByRole('button', { name: 'Sign out' }).tap();
        expect((await logout).status()).toBe(303);
        await expect(page).toHaveURL(/\/\?lang=en$/);
        await page.goto('/my-reservations?lang=en');
        await expect(page).toHaveURL(/\/login$/);
    });

    for (const [role, section] of [['admin', 'Medicines'], ['owner', 'Inventory']]) {
        test(role + ' drawer closes on Escape and when following a link', async ({ page }) => {
            await page.goto('/' + role);
            await signIn(page, role);
            await expect(page).toHaveURL(new RegExp('/' + role + '\\?lang=en$'));

            const menu = page.getByRole('button', { name: 'More', exact: true });
            await expect(menu).toBeVisible();
            const drawer = page.getByRole('dialog', { name: 'More', exact: true });
            const item = drawer.getByText(section, { exact: true });
            await expect(item).toBeHidden();
            await menu.tap();
            await expect(item).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(item).toBeHidden();
            await expect(menu).toBeFocused();

            await menu.tap();
            await item.tap();
            await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
            await expect(item).toBeHidden();
        });
    }

    test('signup blocks weak, mismatched, and malformed input before sending a valid form', async ({ page }) => {
        await page.goto('/signup');
        const create = page.getByRole('button', { name: 'Create account' });
        const email = page.getByLabel('Email address', { exact: true });
        const pass = page.getByLabel('Password', { exact: true });
        const confirmation = page.getByLabel('Confirm password', { exact: true });
        const name = page.getByLabel('Full name');
        const address = 'playwright-signup-' + randomUUID() + '@example.test';
        const alert = page.getByRole('alert');
        let submissions = 0;
        page.on('request', request => {
            if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/auth/register') {
                submissions++;
            }
        });

        await create.tap();
        await expect(name).toBeFocused();
        await expect(alert).toContainText('Enter your name to continue.');
        await name.fill('Playwright Signup');
        await email.fill(address);
        await pass.fill('Aa1!');
        await confirmation.fill('Aa1!');
        await create.tap();
        await expect(pass).toBeFocused();
        await expect(alert).toContainText('Check the password requirements.');
        await pass.fill(password);
        await create.tap();
        await expect(confirmation).toBeFocused();
        await expect(alert).toContainText('The passwords do not match.');

        await page.getByRole('button', { name: 'Show password', exact: true }).first().tap();
        await expect(pass).toHaveAttribute('type', 'text');
        await page.getByRole('button', { name: 'Hide password', exact: true }).first().tap();
        await expect(pass).toHaveAttribute('type', 'password');

        await confirmation.fill(password);
        await email.fill('invalid-email');
        await create.tap();
        await expect(alert).toContainText('Enter a valid email address.');
        await expect(email).toBeFocused();
        await expect(page.locator('input[name=email]:invalid')).toBeVisible();
        expect(submissions).toBe(0);

        await email.fill(address);
        const registration = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/register');
        await create.tap();
        expect((await registration).status()).toBe(201);
        await expect(page.getByRole('navigation', { name: 'Quick navigation' }).getByRole('link', { name: 'Profile' })).toBeVisible();
        expect(submissions).toBe(1);
    });
});

test('invalid sign-in shows feedback and a retry returns to the requested page', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email address', { exact: true }).fill('playwright-customer@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Incorrect-password1!');
    const rejection = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/login');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect((await rejection).status()).toBe(422);
    await expect(page.getByRole('alert')).toContainText('Check your email and password.');
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, 'customer');
    await expect(page).toHaveURL(/\/my-reservations\?lang=en$/);
});

test('medicine search stays on the homepage when blank and shows stocked and empty results', async ({ page }) => {
    await page.goto('/?lang=en');
    const form = page.locator('.reference-hero-search');
    const field = form.getByRole('combobox', { name: 'Medicine or active ingredient name' });
    const submit = form.getByRole('button', { name: 'Search', exact: true });
    await submit.click();
    await expect(field).toBeFocused();
    await expect(form.locator('input[name=search]:invalid')).toBeVisible();
    await expect(page).toHaveURL(/\/\?lang=en$/);

    await field.fill(medicine);
    await submit.click();
    await expect(page).toHaveURL(/\/search\?/);
    const offer = page.locator('.reference-offer').filter({ hasText: 'Mawjood Demo Stock Pharmacy' });
    await expect(offer).toBeVisible();
    await expect(offer.locator('.reference-offer-stock')).toHaveAttribute('data-positive', 'true');
    const initialCard = await offer.boundingBox();
    await offer.locator('.reference-offer-packages').click();
    await expect(offer.getByRole('dialog')).toBeVisible();
    expect((await offer.boundingBox()).height).toBe(initialCard.height);
    await expect(offer.getByRole('heading', { name: medicine, exact: true })).toBeVisible();
    await offer.locator('.medicine-add:enabled').first().click();
    await expect(page.locator('.mw-toast-review')).toBeVisible();
    await expect(offer.getByRole('dialog')).toBeHidden();
    await offer.locator('.reference-offer-packages').press('Enter');
    await expect(offer.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(offer.getByRole('dialog')).toBeHidden();

    await page.goto('/?lang=en');
    await field.fill('NoSuchTestMedicine');
    await submit.click();
    await expect(page).toHaveURL(/\/search\?/);
    await expect(page.getByText('No medicines match these filters.', { exact: true })).toBeVisible();
    if (page.viewportSize()?.width <= 730) await page.getByRole('button', { name: 'Show map', exact: true }).click();
    const map = page.locator('.reference-search-map-frame .medicine-map[aria-busy=false]');
    await expect(map).toBeVisible();
    await expect(map.locator('.medicine-map-pin')).toHaveCount(0);
});

for (const mobile of [true, false]) for (const language of ['ar', 'en']) for (const theme of ['light', 'dark']) {
    test.describe(`prescription ${mobile ? 'phone' : 'desktop'} ${language} ${theme}`, () => {
        test.use({
            isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block',
            viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
        });
        test('prescription consent resets when the selected photo or provider changes', async ({ page }) => {
            const ar = language === 'ar';
            await page.addInitScript(prefs => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(prefs)), { language: 'en', theme });
            await page.goto('/read-prescription?lang=en');
            await signIn(page, 'customer');
            await expect(page).toHaveURL(/\/read-prescription\?lang=en$/);
            if (ar) await page.goto('/read-prescription?lang=ar');
            await expect(page.locator('html')).toHaveAttribute('lang', language);
            await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);
            const upload = page.getByLabel(ar ? 'صورة الوصفة' : 'Prescription photo');
            const scan = page.getByRole('button', { name: ar ? 'مسح' : 'Scan', exact: true });
            const geminiConsent = page.getByRole('checkbox', { name: ar ? /أوافق على إرسال هذه الصورة/ : /I consent to sending this photo/ });
            await expect(page.locator('.rx-progress li')).toHaveCount(3);
            await expect(geminiConsent).toHaveCount(0);
            await upload.setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: photo });
            await expect(geminiConsent).not.toBeChecked();
            await expect(scan).toBeDisabled();
            await geminiConsent.check();
            await expect(scan).toBeEnabled();
            await page.getByLabel(ar ? 'قارئ الوصفة' : 'Prescription reader').selectOption('ollama');
            const localConsent = page.getByRole('checkbox', { name: ar ? /أوافق على معالجة الصورة محليًا/ : /I consent to Mawjood processing this photo locally/ });
            await expect(localConsent).not.toBeChecked();
            await expect(scan).toBeDisabled();
            await localConsent.check();
            await expect(scan).toBeEnabled();
            await upload.setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: photo });
            await expect(localConsent).not.toBeChecked();
            await expect(scan).toBeDisabled();
        });
    });
}

test('partial prescription opens the selected pharmacy checkout on each click', async ({ page }) => {
    await page.route('**/prescriptions/read', route => route.fulfill({json:{data:[{name:'Enzoflam'}, {name:'PanD'}]}}));
    const data = Array.from({length: 8}, (_, index) => {
        const pharmacy = {id:index + 1, name_en:'Store ' + index, photo_url: 'data:image/png;base64,' + photo.toString('base64')};
        const medicine = {name_en:'Enzoflam', pack_size:10, pack_unit:'tablet', photo_url: 'data:image/png;base64,' + photo.toString('base64')};
        const listing = {id:index + 1, pharmacy, medicine, available_quantity:5, selling_price:'2.750', currency:'JOD'};
        return {pharmacy, items:[
            {name:'Enzoflam', quantity:1, packages:[listing], selected_listing_id:null},
            {name:'PanD', quantity:1, packages:[], selected_listing_id:null},
        ]};
    });
    await page.route('**/prescriptions/pharmacies', route => {
        const { page: current, per_page: size, sort } = route.request().postDataJSON();
        const sorted = sort === 'name_desc' ? [...data].reverse() : data;
        return route.fulfill({ json: {
            data: sorted.slice((current - 1) * size, current * size),
            meta: { match_type: 'partial', current_page: current, last_page: Math.ceil(data.length / size),
                per_page: size, total: data.length, sort },
        } });
    });
    await page.goto('/read-prescription?lang=en');
    await signIn(page,'customer');
    await page.getByLabel('Prescription photo').setInputFiles({name:'photo.png', mimeType:'image/png', buffer:photo});
    await page.getByRole('checkbox',{name:/I consent to sending this photo/}).check();
    await page.getByRole('button',{name:'Scan',exact:true}).click();
    await page.locator('.prescription-confirm').getByRole('button', { name: 'Search', exact: true }).click();
    const results = page.locator('.prescription-results');
    const cards = results.locator('.prescription-pharmacy');
    await expect(cards).toHaveCount(8);
    await results.getByLabel('Results per page').selectOption('3');
    await expect(cards).toHaveCount(3);
    await results.getByLabel('Sort by').selectOption('name_desc');
    await expect(cards.first()).toContainText('Store 7');
    await results.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(cards.first()).toContainText('Store 4');
    await expect(results.getByLabel('Results per page')).toHaveValue('3');
    await results.getByLabel('Sort by').selectOption('availability');
    await expect(cards.first()).toContainText('Store 0');
    for (const index of [0,1]) {
        if (index) await page.setViewportSize({width:390,height:844});
        const card = page.locator('.prescription-pharmacy').nth(index);
        await card.locator('select').selectOption({index:1});
        await card.scrollIntoViewIfNeeded();
        await expect(card.locator('img')).toHaveCount(2);
        await expect.poll(() => card.locator('img').evaluateAll(images => images.filter(image => image.naturalWidth > 0).length)).toBe(2);
        await card.getByRole('button',{name:'Add available medicines to reservation'}).click();
        const checkout = page.locator('.reservation-checkout');
        await expect(checkout).toBeFocused();
        await expect(checkout.locator('h2').first()).toBeInViewport();
        await expect(checkout).toContainText('Store ' + index);
        await expect(checkout).toContainText('Enzoflam');
        await expect(checkout).not.toContainText('PanD');
    }
});

async function confirmAndOpenDetails(page, button) {
    const created = page.waitForResponse(response => response.url().endsWith('/api/v1/reservations')
        && response.request().method() === 'POST');
    await button.click();
    const response = await created;
    expect(response.ok()).toBeTruthy();
    const { data } = await response.json();
    await expect(page).toHaveURL('/my-reservations?reservation=' + data.id + '&lang=en');
    await expect(page.locator('.customer-booking-details')).toContainText(data.code);
    return data;
}

test('ordinary checkout and legacy links open the same reservation details', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    await page.goto('/reserve?' + new URLSearchParams({ ...await demoListing(page), lang: 'en' }));
    await page.getByRole('button', { name: 'Review total' }).click();
    const order = await confirmAndOpenDetails(page, page.getByRole('button', { name: 'Confirm reservation' }));
    for (const path of ['/reserve', '/read-prescription']) {
        await page.goto(path + '?reservation=' + order.id + '&lang=en');
        await expect(page).toHaveURL('/my-reservations?reservation=' + order.id + '&lang=en');
        await expect(page.locator('.customer-booking-details')).toContainText(order.code);
    }

    const details = page.locator('.customer-booking-details');
    await details.locator('.destructive-action').click();
    const form = details.locator('.customer-cancel-confirmation');
    await form.locator('select[name=reason]').selectOption('ordered_by_mistake');
    const cancelled = page.waitForResponse(response => response.request().method() === 'POST'
        && response.url().endsWith('/reservations/' + order.id + '/cancel'));
    await form.locator('button[type=submit]').click();
    expect((await cancelled).ok()).toBe(true);
    await expect(details.locator('.customer-booking-status')).toHaveText('Cancelled');
    await expect(details.locator('.customer-pickup-code')).toHaveCount(0);
});

test('partial prescription keeps the remainder and excludes the first pharmacy after reload', async ({ page }) => {
    await page.route('**/prescriptions/read', route => route.fulfill({ json: { data: [
        { name: 'Paracetamol', strength: '500 mg' }, { name: 'Demo Missing Pack' },
    ] } }));
    await page.goto('/read-prescription?lang=en');
    await signIn(page, 'customer');
    await page.getByLabel('Prescription photo').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: photo });
    await page.getByRole('checkbox', { name: /I consent to sending this photo/ }).check();
    await page.getByRole('button', { name: 'Scan', exact: true }).click();
    const searchButton = page.locator('.prescription-confirm').getByRole('button', { name: 'Search', exact: true });
    const verified = page.getByRole('checkbox', { name: /I checked each selected strength/ });
    await expect(searchButton).toBeDisabled();
    await verified.check();
    await expect(searchButton).toBeEnabled();
    const strength = page.locator('.prescription-medicine-line input[maxlength="50"]').first();
    await strength.fill('50 mg');
    await expect(verified).not.toBeChecked();
    await expect(searchButton).toBeDisabled();
    await strength.fill('500 mg');
    await verified.check();
    await searchButton.click();
    await page.getByRole('button', { name: 'Add available medicines to reservation' }).first().click();
    await page.getByRole('button', { name: 'Review total' }).click();
    // A slow background refresh must not block the confirmed order or its remainder.
    const detail = /\/api\/v1\/reservations\/\d+$/;
    const refresh = page.waitForResponse(detail);
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(detail, async route => {
        await gate;
        await route.continue();
    }, { times: 1 });
    let order;
    try {
        order = await confirmAndOpenDetails(page, page.getByRole('button', { name: 'Confirm reservation' }));
        await expect(page.locator('.customer-booking-details')).toContainText('Demo Missing Pack');
        expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('Demo Missing Pack');
    } finally {
        release();
    }
    expect((await refresh).ok()).toBeTruthy();
    await page.reload();
    await expect(page.locator('.customer-booking-details')).toContainText('Demo Missing Pack');
    const search = page.waitForRequest('**/prescriptions/pharmacies');
    await page.getByRole('link', { name: 'Search for Demo Missing Pack' }).click();
    await expect(page).toHaveURL('/search?continue_from=' + order.id + '&lang=en&line=0');
    const payload = (await search).postDataJSON();
    expect(order.pharmacy_id).toBe((await demoListing(page)).pharmacy);
    expect(payload.exclude_pharmacy_ids).toEqual([order.pharmacy_id]);
    expect(payload.items.map(item => item.name)).toEqual(['Demo Missing Pack']);
    expect(payload.group_by).toBe('pharmacy');
    await expect(page.locator('.medicine-search-page #medicine-query')).toHaveValue('Demo Missing Pack');
    await expect(page.locator('.remainder-search')).toHaveCount(0);
    const filtered = page.waitForRequest('**/prescriptions/pharmacies');
    await page.getByRole('checkbox', { name: 'In stock only' }).check();
    const next = (await filtered).postDataJSON();
    expect(next.in_stock).toBe('1');
    expect(next.exclude_pharmacy_ids).toEqual([order.pharmacy_id]);
    expect(next.items).toEqual(payload.items);
    expect(page.url()).not.toContain('Missing');
    await expect(page.locator('.reference-search-empty')).toBeVisible();
    await page.goto('/my-reservations?reservation=' + order.id + '&lang=en');
    const details = page.locator('.customer-booking-details');
    await details.locator('.destructive-action').click();
    const form = details.locator('.customer-cancel-confirmation');
    await form.locator('select[name=reason]').selectOption('ordered_by_mistake');
    await form.locator('button[type=submit]').click();
    await expect(details.locator('.customer-booking-status')).toHaveText('Cancelled');
});

test('remaining prescription uses search cards and retains the parent at checkout', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    const items = [{ name: 'Demo Missing Pack', strength: '10 mg', quantity: 3 }, { name: 'Paracetamol', strength: '500 mg', quantity: 2 }];
    await page.route('**/reservations/985432', route => route.fulfill({ json: { data: {
        id: 985432, prescription_remainder: { items, exclude_pharmacy_ids: [985433], version: 'test-version' },
    } } }));
    await page.goto('/read-prescription?continue_from=985432&lang=en&line=1');
    await expect(page).toHaveURL(/\/search\?continue_from=985432/);
    await expect(page.locator('#medicine-query')).toHaveValue('Paracetamol');
    await expect(page.locator('.reference-searched-pack')).toContainText('500 mg');
    await expect(page.locator('.reference-search-map-frame')).toBeVisible();
    await page.locator('.reference-offer-packages').first().click();
    await page.locator('dialog[open] .medicine-add').first().click();
    await page.getByRole('button', { name: 'Review total' }).click();
    await page.route('**/api/v1/reservations', route => route.fulfill({ status: 409, json: { message: 'Test stop' } }));
    const sent = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/v1/reservations'));
    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    const body = (await sent).postDataJSON();
    expect(body.continued_from_reservation_id).toBe(985432);
    expect(body.continuation_version).toBe('test-version');
    expect(body.items[0].quantity).toBe(2);
    expect(body.remaining_items).toEqual([items[0]]);
});

test('Arabic mobile continuation keeps other lines when editing and does not store names', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    const items = [{ name: 'Paracetamol', strength: '500 mg', quantity: 2 }, { name: 'Demo Missing Pack', quantity: 3 }];
    await page.route('**/reservations/985434', route => route.fulfill({ json: { data: {
        id: 985434, prescription_remainder: { items, exclude_pharmacy_ids: [985433], version: 'mobile' },
    } } }));
    await page.goto('/read-prescription?continue_from=985434&lang=ar');
    await expect(page.locator('.reference-offer-packages').first()).toBeVisible();
    await expect(page.locator('.reference-mobile-map-toggle').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.goto('/search?continue_from=985434&lang=ar&line=1');
    const input = page.locator('#medicine-query');
    await expect(input).toHaveValue('Demo Missing Pack');
    await input.fill('Demo New Pack');
    const changed = page.waitForRequest('**/prescriptions/pharmacies');
    await input.press('Enter');
    expect((await changed).postDataJSON().items).toEqual([{ name: 'Demo New Pack', strength: '', quantity: 3 }]);
    await expect(page.locator('.prescription-medicine-line')).toHaveCount(0);
    expect(page.url()).not.toContain('Demo');
    expect(await page.evaluate(() => sessionStorage.getItem('mawjood.recent-searches.v1') || '')).not.toContain('Demo New Pack');
});

test('payment dialog handles closed checkout, delayed confirmation and live refund states', async ({ page, baseURL }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    const endpoint = '**/api/v1/reservations/900001';
    const now = new Date().toISOString();
    const booking = {
        id: 900001, code: 'TESTCARD', status: 'confirmed', items: [], created_at: now, confirmed_at: now,
        status_changed_at: now, pickup_deadline: new Date(Date.now() + 3600000).toISOString(),
        pricing: { currency: 'JOD', total: '2.100' }, pickup_code_state: 'choose',
        stripe_sandbox: { can_start: true, paid: false, amount_usd: '3.33' },
    };
    let version = 0;
    await page.route(endpoint, route => route.fulfill({ json: { data: booking } }));
    await page.route(endpoint + '/stripe-sandbox', route => route.fulfill({ json: { data: { url: baseURL + '/up' } } }));
    await page.route(endpoint + '/stripe-sandbox/status', route => route.fulfill({ json: { data: { paid: false } } }));
    await page.route('**/api/v1/live-updates', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.versions.reservations = String(version);
        await route.fulfill({ json });
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.evaluate(() => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify({ theme: 'dark', language: 'ar' })));
    await page.goto('/my-reservations?reservation=900001&lang=ar');
    await expect(page.locator('.booking-pay')).toContainText('اختر طريقة الدفع');
    await expect(page.locator('html')).toHaveAttribute('data-customer-theme', 'dark');
    await page.evaluate(() => { window.sameBookingPage = true; });
    const opened = page.waitForEvent('popup');
    await page.locator('.booking-pay .stripe-payment-button').click();
    const tab = await opened;
    await tab.waitForURL(baseURL + '/up');
    await tab.close();
    const feedback = page.locator('.payment-feedback');
    await expect(feedback).toHaveAttribute('data-state', 'closed');
    await page.keyboard.press('Escape');
    async function nextState(changes) {
        Object.assign(booking, changes);
        version++;
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    }
    await nextState({ stripe_sandbox: { ...booking.stripe_sandbox, last_attempt_failed: true } });
    await expect(feedback).toHaveAttribute('data-state', 'declined', { timeout: 10000 });
    await nextState({ stripe_sandbox: { paid: true, amount_usd: '3.33' }, paid_at: now, card_amount_cents: 333 });
    await expect(feedback).toHaveAttribute('data-state', 'paid', { timeout: 10000 });
    await page.keyboard.press('Escape');
    const refund = page.locator('.booking-refund');
    await nextState({ status: 'expired', refund_status: 'pending', refund_started_at: now });
    await expect(refund).toContainText('جارٍ معالجة الاسترداد', { timeout: 10000 });
    await nextState({ refund_status: 'failed' });
    await expect(refund).toContainText('الاسترداد يحتاج متابعة', { timeout: 10000 });
    await nextState({ refund_status: 'succeeded', payment_refund: { occurred_at: now, amount_usd_cents: 333 } });
    await expect(refund).toContainText('تم استرداد المبلغ', { timeout: 10000 });
    await expect(refund).toContainText('USD 3.33');
    expect(await page.evaluate(() => window.sameBookingPage && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('submitting a saved draft opens its details and clears the draft', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    const stock = await demoListing(page);
    await page.evaluate(({ pharmacy, listing }) => {
        const key = 'mawjood.reservation-drafts.' + window.mawjood.settings.accountId;
        sessionStorage.setItem(key, JSON.stringify({ [pharmacy]: { name: 'Demo', items: [{ id: listing, quantity: 1 }] } }));
    }, stock);
    await page.goto('/reserve?' + new URLSearchParams({ ...stock, draft: 1, lang: 'en' }));
    await expect(page.locator('.draft-dialog')).toBeVisible();
    await expect(page.locator('[name="payment-display"]')).toHaveCount(0);
    await confirmAndOpenDetails(page, page.getByRole('button', { name: 'Send reservation request' }));
    expect(await page.evaluate(pharmacy => {
        const key = 'mawjood.reservation-drafts.' + window.mawjood.settings.accountId;
        return JSON.parse(sessionStorage.getItem(key) || '{}')[pharmacy];
    }, stock.pharmacy)).toBeUndefined();
});

for (const mobile of [true, false]) {
    test.describe('Prescription reader ' + (mobile ? 'phone' : 'desktop'), () => {
        test.use({ isMobile: mobile, hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
        for (const lang of ['ar', 'en']) for (const theme of ['light', 'dark']) {
            test(lang + ' ' + theme + ' rejects invalid photos and requires fresh consent after AI failure', async ({ page }) => {
                const ar = lang === 'ar';
                await page.goto('/read-prescription?lang=en');
                await signIn(page, 'customer');
                await page.locator('.prescription-upload').waitFor();
                await page.evaluate(settings => localStorage.setItem('mawjood.portal.preferences.v1', JSON.stringify(settings)), { language: lang, theme });
                await page.goto('/read-prescription?lang=' + lang);
                await expect(page.locator('html')).toHaveAttribute('data-customer-theme', theme);

                let reads = 0;
                await page.route('**/prescriptions/read', route => {
                    reads++;
                    return route.fulfill(reads === 1 ? { status: 503, json: { message: 'Unavailable' } }
                        : { json: { data: [{ name: 'Demo' }] } });
                });
                const form = page.locator('.prescription-upload');
                const upload = form.locator('input[type=file]');
                const consent = form.getByRole('checkbox');
                const scan = form.getByRole('button', { name: ar ? 'مسح' : 'Scan', exact: true });
                const choose = buffer => upload.setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer });
                await choose(photo);
                await consent.check();
                await choose(Buffer.from('invalid'));
                await expect(page.getByText(/تعذّر قراءة الصورة|Could not read that image/).first()).toBeVisible();
                await expect(scan).toHaveCount(0);
                await choose(Buffer.alloc(5 * 1024 * 1024 + 1));
                await expect(page.getByText(/٥ ميغابايت|5 MB/).first()).toBeVisible();
                await expect(consent).toHaveCount(0);
                expect(reads).toBe(0);

                await choose(photo);
                await expect(scan).toBeDisabled();
                await consent.check();
                await scan.click();
                await form.getByRole('button', { name: /Ollama/ }).click();
                await expect(consent).not.toBeChecked();
                await expect(scan).toBeDisabled();
                await consent.check();
                await scan.click();
                await expect(page.locator('.prescription-confirm')).toBeVisible();
                expect(reads).toBe(2);
            });
        }
    });
}

test('closing checkout during a status outage reports uncertainty without starting a second payment', async ({ page, baseURL }) => {
    await page.goto('/my-reservations?lang=en');
    await signIn(page, 'customer');
    await expect(page.locator('.customer-bookings')).toBeVisible();
    const endpoint = '**/api/v1/reservations/900002';
    const now = new Date().toISOString();
    const booking = {
        id: 900002, code: 'OFFLINE', status: 'confirmed', items: [], created_at: now, confirmed_at: now,
        status_changed_at: now, pickup_deadline: new Date(Date.now() + 3600000).toISOString(),
        pricing: { currency: 'JOD', total: '2.100' }, pickup_code_state: 'choose',
        stripe_sandbox: { can_start: true, can_refresh: false, paid: false, amount_usd: '3.33' },
    };
    let starts = 0;
    await page.route(endpoint, route => route.fulfill({ json: { data: booking } }));
    await page.route(endpoint + '/stripe-sandbox', route => {
        starts++;
        return route.fulfill({ json: { data: { url: baseURL + '/up' } } });
    });
    // The temporary checking message may disappear before a slow network fails.
    let disconnect;
    const outage = new Promise(resolve => { disconnect = resolve; });
    await page.route(endpoint + '/stripe-sandbox/status', async route => {
        await outage;
        await route.abort('internetdisconnected');
    });
    await page.goto('/my-reservations?reservation=900002&lang=en');
    const pay = page.locator('.booking-pay .stripe-payment-button');
    const opened = page.waitForEvent('popup');
    await pay.click();
    const tab = await opened;
    await tab.waitForURL(baseURL + '/up');
    await pay.evaluate(button => { button.click(); button.click(); });
    await tab.close();
    const feedback = page.locator('.payment-feedback');
    await expect(feedback).toHaveAttribute('data-state', 'checking');
    await expect(feedback).toBeHidden({ timeout: 8000 });
    disconnect();
    await expect(feedback).toHaveAttribute('data-state', 'unknown');
    expect(starts).toBe(1);
});
