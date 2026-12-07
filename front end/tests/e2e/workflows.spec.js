import { randomUUID } from 'node:crypto';
import { expect, test } from 'playwright/test';

const password = 'Playwright-test1!';
const medicine = 'Demo Paracetamol Tablets';
const photo = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII=', 'base64');

test.beforeEach(async ({ context, baseURL }) => {
    const origin = new URL(baseURL).origin;
    await context.route(/^https?:\/\//, route => {
        if (new URL(route.request().url()).origin === origin) {
            return route.continue();
        }
        return route.abort();
    });
});

async function signIn(page, role) {
    await page.getByLabel('Email', { exact: true }).fill('playwright-' + role + '@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test.describe('Mobile browser', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

    test('guest menu links work at phone width and language switching keeps the page', async ({ page }) => {
        await page.goto('/?lang=en');
        const header = page.getByRole('banner');
        const main = header.getByRole('navigation', { name: 'Main navigation' });
        await expect(main).toBeHidden();
        await header.getByLabel('Main menu').tap();
        await expect(main.getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
        await main.getByRole('link', { name: 'Pharmacies', exact: true }).tap();
        await expect(page).toHaveURL(/\/pharmacy-directory\?lang=en$/);
        await expect(main).toBeHidden();

        await header.getByRole('link', { name: 'التبديل إلى العربية' }).tap();
        await expect(page).toHaveURL(/\/pharmacy-directory\?lang=ar$/);
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
        await header.locator('summary[aria-label="القائمة الرئيسية"]').tap();
        const current = header.getByRole('navigation', { name: 'القائمة الرئيسية' });
        await expect(current.getByRole('link', { name: 'الصيدليات', exact: true })).toHaveAttribute('aria-current', 'page');
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
            .toBeLessThanOrEqual(1);
    });

    test('customer account menu closes the main menu and sign-out protects history', async ({ page }) => {
        await page.goto('/my-reservations?lang=en');
        await expect(page).toHaveURL(/\/login$/);
        await signIn(page, 'customer');
        await expect(page).toHaveURL(/\/my-reservations\?lang=en$/);

        const header = page.getByRole('banner');
        const main = header.getByRole('navigation', { name: 'Main navigation' });
        const account = header.getByRole('navigation', { name: 'Account' });
        await header.getByLabel('Main menu').tap();
        await expect(main).toBeVisible();
        await header.locator('summary[aria-label="Account"]').tap();
        await expect(main).toBeHidden();
        await expect(account).toBeVisible();
        await account.getByRole('link', { name: 'My profile' }).tap();
        await expect(page).toHaveURL(/\/my-profile\?lang=en$/);

        await header.locator('summary[aria-label="Account"]').tap();
        await account.getByRole('button', { name: 'Sign out' }).tap();
        await expect(page).toHaveURL(/\/\?lang=en$/);
        await page.goto('/my-reservations?lang=en');
        await expect(page).toHaveURL(/\/login$/);
    });

    for (const [role, section] of [['admin', 'Medicines'], ['owner', 'Inventory']]) {
        test(role + ' drawer closes on Escape and when following a link', async ({ page }) => {
            await page.goto('/' + role);
            await signIn(page, role);
            await expect(page).toHaveURL(new RegExp('/' + role + '$'));

            const menu = page.getByRole('button', { name: 'Navigation menu', exact: true });
            const drawer = page.locator('#sidebar-navigation');
            await expect(menu).toHaveAttribute('aria-expanded', 'false');
            await menu.tap();
            await expect(drawer).toHaveAttribute('data-open', 'true');
            await page.keyboard.press('Escape');
            await expect(menu).toHaveAttribute('aria-expanded', 'false');
            await expect(menu).toBeFocused();

            await menu.tap();
            await drawer.getByRole('link', { name: section, exact: true }).tap();
            await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
            await expect(menu).toHaveAttribute('aria-expanded', 'false');
        });
    }

    test('signup blocks weak, mismatched, and malformed input before sending a valid form', async ({ page }) => {
        await page.goto('/signup');
        const create = page.getByRole('button', { name: 'Create account' });
        const email = page.getByLabel('Email', { exact: true });
        const pass = page.getByLabel('Password', { exact: true });
        const confirmation = page.getByLabel('Confirm password', { exact: true });
        await expect(create).toBeDisabled();
        await page.getByLabel('Full name').fill('Playwright Signup');
        await email.fill('invalid-email');
        await pass.fill('Aa1!');
        await confirmation.fill('Aa1!');
        await expect(create).toBeDisabled();
        await pass.fill(password);
        await expect(confirmation).toHaveAttribute('aria-invalid', 'true');
        await expect(page.getByRole('status')).toHaveText('Passwords do not match.');
        await expect(create).toBeDisabled();

        await page.getByRole('button', { name: 'Show password', exact: true }).tap();
        await expect(pass).toHaveAttribute('type', 'text');
        await page.getByRole('button', { name: 'Hide password', exact: true }).tap();
        await expect(pass).toHaveAttribute('type', 'password');

        await confirmation.fill(password);
        await expect(create).toBeEnabled();
        let submissions = 0;
        page.on('request', request => {
            if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/v1/auth/register') {
                submissions++;
            }
        });
        await create.tap();
        await expect(email).toBeFocused();
        await expect(page.locator('input[name=email]:invalid')).toBeVisible();
        expect(submissions).toBe(0);

        await email.fill('playwright-signup-' + randomUUID() + '@example.test');
        const registration = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/register');
        await create.tap();
        expect((await registration).status()).toBe(201);
        await expect(page.getByRole('heading', { name: 'Customer account created' })).toBeVisible();
        expect(submissions).toBe(1);
    });
});

test('invalid sign-in shows feedback and a retry returns to the requested page', async ({ page }) => {
    await page.goto('/my-reservations?lang=en');
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email', { exact: true }).fill('playwright-customer@example.test');
    await page.getByLabel('Password', { exact: true }).fill('Incorrect-password1!');
    const rejection = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/auth/login');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect((await rejection).status()).toBe(422);
    await expect(page.getByText('The provided credentials are incorrect.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await signIn(page, 'customer');
    await expect(page).toHaveURL(/\/my-reservations\?lang=en$/);
});

test('medicine search stays on the homepage when blank and shows stocked and empty results', async ({ page }) => {
    await page.goto('/?lang=en');
    const form = page.locator('#landing-medicine-search');
    const field = form.getByRole('searchbox', { name: 'Medicine name' });
    const submit = form.getByRole('button', { name: 'Find medicine' });
    await submit.click();
    await expect(field).toBeFocused();
    await expect(form.locator('input[name=search]:invalid')).toBeVisible();
    await expect(page).toHaveURL(/\/\?lang=en$/);

    await field.fill(medicine);
    await submit.click();
    await expect(page).toHaveURL(/\/reserve\?/);
    await expect(page.getByText(medicine, { exact: true }).first()).toBeVisible();

    await page.goto('/?lang=en');
    await field.fill('NoSuchTestMedicine');
    await submit.click();
    await expect(page).toHaveURL(/\/reserve\?/);
    await expect(page.getByText('No medicines match these filters.', { exact: true })).toBeVisible();
});

test('prescription consent resets when the selected photo or provider changes', async ({ page }) => {
    await page.goto('/read-prescription?lang=en');
    await signIn(page, 'customer');
    await expect(page).toHaveURL(/\/read-prescription\?lang=en$/);

    const upload = page.getByLabel('Prescription photo');
    const scan = page.getByRole('button', { name: 'Scan', exact: true });
    const geminiConsent = page.getByRole('checkbox', { name: /I consent to sending this photo/ });
    await expect(scan).toBeDisabled();
    await geminiConsent.check();
    await expect(scan).toBeDisabled();
    await upload.setInputFiles({ name: 'first.png', mimeType: 'image/png', buffer: photo });
    await expect(geminiConsent).not.toBeChecked();
    await expect(scan).toBeDisabled();
    await geminiConsent.check();
    await expect(scan).toBeEnabled();

    await page.getByLabel('Prescription reader').selectOption('ollama');
    const localConsent = page.getByRole('checkbox', { name: /I consent to Mawjood processing this photo locally/ });
    await expect(localConsent).not.toBeChecked();
    await expect(scan).toBeDisabled();
    await localConsent.check();
    await expect(scan).toBeEnabled();
    await upload.setInputFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: photo });
    await expect(localConsent).not.toBeChecked();
    await expect(scan).toBeDisabled();
});
