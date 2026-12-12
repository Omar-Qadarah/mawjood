import { randomBytes } from 'node:crypto';
import { expect, test } from 'playwright/test';

const password = 'Playwright-test1!';

async function useLocalServer(context, baseURL) {
    const origin = new URL(baseURL).origin;
    await context.route(/^https?:\/\//, route =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
}

async function signIn(page, email) {
    await page.getByLabel('Email address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

function responseFor(page, path, method) {
    return page.waitForResponse(response =>
        new URL(response.url()).pathname === path && response.request().method() === method);
}

async function addCustomer(page, name, email) {
    await page.getByRole('main').getByRole('button', { name: 'Add customer', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add customer' });
    await dialog.getByLabel('Full name', { exact: true }).fill(name);
    await dialog.getByLabel('Email', { exact: true }).fill(email);
    await dialog.getByLabel('Initial password').fill(password);

    const result = responseFor(page, '/api/v1/admin/customers', 'POST');
    await dialog.getByRole('button', { name: 'Save customer' }).click();
    const response = await result;
    expect(response.status()).toBe(201);
    await expect(dialog).toBeHidden();
    return (await response.json()).data.id;
}

async function prepareDeactivation(page, name) {
    await page.goto('/admin?section=customers&lang=en');
    const row = page.locator('.admin-customer-row').filter({ hasText: name });
    await row.click();
    await page.getByRole('button', { name: 'Edit customer details' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit customer details' });
    await dialog.locator('[name="is_active"]').selectOption('0');
    return { dialog, row };
}

test('a pharmacy keeps an active owner when an owner account is deactivated', async ({ page, context, browser, baseURL }) => {
    test.setTimeout(60000);
    await useLocalServer(context, baseURL);

    const suffix = randomBytes(5).toString('hex').replace(/\d/g, digit => 'klmnopqrst'[Number(digit)]).toUpperCase();
    const firstOwner = 'Browser First Owner ' + suffix;
    const firstEmail = 'ownership-first-' + suffix.toLowerCase() + '@example.test';
    const secondEmail = 'ownership-second-' + suffix.toLowerCase() + '@example.test';
    const pharmacyName = 'Browser Ownership Pharmacy ' + suffix;

    await page.goto('/admin?section=customers&lang=en');
    await signIn(page, 'playwright-admin@example.test');
    await expect(page).toHaveURL(/\/admin\?lang=en&section=customers$/);
    const firstOwnerId = await addCustomer(page, firstOwner, firstEmail);
    await addCustomer(page, 'Browser Second Owner ' + suffix, secondEmail);

    const pharmacyId = await test.step('Create a pharmacy with one owner', async () => {
        await page.goto('/admin?section=pharmacies&lang=en');
        await page.getByRole('main').getByRole('button', { name: 'Add pharmacy', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Add pharmacy', exact: true });
        await dialog.locator('[name="name_ar"]').fill('صيدلية اختبار المالك');
        await dialog.locator('[name="name_en"]').fill(pharmacyName);
        await dialog.locator('[name="license_no"]').fill('OWNER-E2E-' + suffix);
        await dialog.locator('[name="address"]').fill('Browser test street, Amman');
        await dialog.locator('[name="governorate"]').selectOption('Amman');
        await dialog.locator('[name="city"]').selectOption('Amman');
        await dialog.locator('[name="latitude"]').fill('31.9539');
        await dialog.locator('[name="longitude"]').fill('35.9106');

        await expect(dialog.locator('.leaflet-marker-icon')).toBeVisible();
        const create = dialog.getByRole('button', { name: 'Save', exact: true });
        const owner = dialog.locator('[name="owner_email"]');
        await create.click();
        await expect(owner).toBeFocused();
        expect(await owner.evaluate(field => field.validity.valueMissing)).toBe(true);
        await owner.fill(firstEmail);
        const result = responseFor(page, '/api/v1/admin/pharmacies', 'POST');
        await create.click();
        const response = await result;
        expect(response.status()).toBe(201);
        const { data: pharmacy } = await response.json();
        expect(pharmacy.memberships_count).toBe(1);
        await expect(dialog).toBeHidden();
        return pharmacy.id;
    });

    const customerPath = '/api/v1/admin/customers/' + firstOwnerId;
    await test.step('Block deactivation of the sole owner', async () => {
        const { dialog, row } = await prepareDeactivation(page, firstOwner);
        const result = responseFor(page, customerPath, 'PATCH');
        await dialog.getByRole('button', { name: 'Save customer' }).click();
        expect((await result).status()).toBe(409);
        await expect(dialog.getByRole('alert')).toContainText('Assign another active owner');
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(row.getByText('Active', { exact: true })).toBeVisible();
    });

    await test.step('Assign a second owner and deactivate the first owner', async () => {
        // Additional owners can only be linked through the admin API.
        const csrf = (await context.cookies()).find(cookie => cookie.name === 'XSRF-TOKEN');
        const assignment = await page.request.patch('/api/v1/admin/pharmacies/' + pharmacyId, {
            headers: { Accept: 'application/json', Referer: page.url(), 'X-XSRF-TOKEN': decodeURIComponent(csrf.value) },
            data: { owner_email: secondEmail, status: 'active' },
        });
        expect(assignment.status()).toBe(200);
        expect((await assignment.json()).data.memberships_count).toBe(2);

        const { dialog: customer, row } = await prepareDeactivation(page, firstOwner);
        const result = responseFor(page, customerPath, 'PATCH');
        await customer.getByRole('button', { name: 'Save customer' }).click();
        const deactivated = await result;
        expect(deactivated.status()).toBe(200);
        expect((await deactivated.json()).data.is_active).toBe(false);
        await expect(row.getByText('Inactive', { exact: true })).toBeVisible();
    });

    await test.step('Verify the second owner can access the pharmacy', async () => {
        const ownerContext = await browser.newContext({ baseURL });
        try {
            await useLocalServer(ownerContext, baseURL);
            const ownerPage = await ownerContext.newPage();
            await ownerPage.goto('/owner');
            await signIn(ownerPage, secondEmail);
            await expect(ownerPage).toHaveURL(/\/owner\?lang=en$/);
            await ownerPage.goto('/owner?view=my-pharmacies&lang=en');
            await expect(ownerPage.getByRole('button', { name: pharmacyName })).toBeVisible();
        } finally {
            await ownerContext.close();
        }
    });
});
