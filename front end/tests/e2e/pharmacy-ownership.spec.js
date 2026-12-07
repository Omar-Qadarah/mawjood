import { randomBytes } from 'node:crypto';
import { expect, test } from 'playwright/test';

const password = 'Playwright-test1!';

async function useLocalServer(context, baseURL) {
    const origin = new URL(baseURL).origin;
    await context.route(/^https?:\/\//, route =>
        new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
}

async function signIn(page, email) {
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

function responseFor(page, path, method) {
    return page.waitForResponse(response =>
        new URL(response.url()).pathname === path && response.request().method() === method);
}

async function addCustomer(page, name, email) {
    await page.getByRole('button', { name: 'Add customer', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add customer' });
    await dialog.getByLabel('Name', { exact: true }).fill(name);
    await dialog.getByLabel('Email', { exact: true }).fill(email);
    await dialog.getByLabel('Password', { exact: true }).fill(password);

    const result = responseFor(page, '/api/v1/admin/customers', 'POST');
    await dialog.getByRole('button', { name: 'Save customer' }).click();
    const response = await result;
    expect(response.status()).toBe(201);
    await expect(dialog).toBeHidden();
    return (await response.json()).data.id;
}

async function editRecord(page, name, title) {
    const row = page.getByRole('row').filter({ hasText: name });
    await row.getByRole('button', { name: 'Edit ' + name, exact: true }).click();
    return page.getByRole('dialog', { name: title, exact: true });
}

test('a pharmacy keeps an active owner when an owner account is deactivated', async ({ page, context, browser, baseURL }) => {
    test.setTimeout(60000);
    await useLocalServer(context, baseURL);

    const suffix = randomBytes(5).toString('hex').replace(/\d/g, digit => 'klmnopqrst'[Number(digit)]).toUpperCase();
    const firstOwner = 'Browser First Owner ' + suffix;
    const firstEmail = 'ownership-first-' + suffix.toLowerCase() + '@example.test';
    const secondEmail = 'ownership-second-' + suffix.toLowerCase() + '@example.test';
    const pharmacyName = 'Browser Ownership Pharmacy ' + suffix;

    await page.goto('/admin#customers');
    await signIn(page, 'playwright-admin@example.test');
    await expect(page).toHaveURL(/\/admin(?:#.*)?$/);
    await page.goto('/admin#customers');
    const firstOwnerId = await addCustomer(page, firstOwner, firstEmail);
    await addCustomer(page, 'Browser Second Owner ' + suffix, secondEmail);

    const pharmacyId = await test.step('Create a pharmacy with one owner', async () => {
        await page.goto('/admin#pharmacies');
        await page.getByRole('button', { name: 'Add pharmacy', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Add pharmacy', exact: true });
        await dialog.locator('[name="name_ar"]').fill('صيدلية اختبار المالك');
        await dialog.locator('[name="name_en"]').fill(pharmacyName);
        await dialog.locator('[name="license_no"]').fill('OWNER-E2E-' + suffix);
        await dialog.locator('[name="address"]').fill('Browser test street, Amman');
        await dialog.locator('[name="governorate"]').selectOption('Amman');
        await dialog.locator('[name="city"]').selectOption('Amman');
        await dialog.locator('[name="status"]').selectOption('active');
        await dialog.getByRole('button', { name: 'Use map center', exact: true }).click();
        await expect(dialog.getByText('Pharmacy pin placed.')).toBeVisible();

        const create = dialog.getByRole('button', { name: 'Create pharmacy' });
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
        await page.goto('/admin#customers');
        const dialog = await editRecord(page, firstOwner, 'Edit customer');
        await dialog.getByRole('checkbox', { name: 'Active account' }).uncheck();
        const result = responseFor(page, customerPath, 'PATCH');
        await dialog.getByRole('button', { name: 'Save customer' }).click();
        expect((await result).status()).toBe(409);
        await expect(dialog.getByRole('alert')).toContainText('Assign another active owner');
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
        await expect(page.getByRole('row').filter({ hasText: firstOwner })
            .getByRole('cell', { name: 'active', exact: true })).toBeVisible();
    });

    await test.step('Assign a second owner and deactivate the first owner', async () => {
        await page.goto('/admin#pharmacies');
        const pharmacy = await editRecord(page, pharmacyName, 'Edit pharmacy');
        await pharmacy.locator('[name="owner_email"]').fill(secondEmail);
        const assigned = responseFor(page, '/api/v1/admin/pharmacies/' + pharmacyId, 'PATCH');
        await pharmacy.getByRole('button', { name: 'Save changes' }).click();
        const assignment = await assigned;
        expect(assignment.status()).toBe(200);
        expect((await assignment.json()).data.memberships_count).toBe(2);
        await expect(pharmacy).toBeHidden();

        await page.goto('/admin#customers');
        const customer = await editRecord(page, firstOwner, 'Edit customer');
        await customer.getByRole('checkbox', { name: 'Active account' }).uncheck();
        const result = responseFor(page, customerPath, 'PATCH');
        await customer.getByRole('button', { name: 'Save customer' }).click();
        const deactivated = await result;
        expect(deactivated.status()).toBe(200);
        expect((await deactivated.json()).data.is_active).toBe(false);
        await expect(page.getByRole('row').filter({ hasText: firstOwner })
            .getByRole('cell', { name: 'inactive', exact: true })).toBeVisible();
    });

    await test.step('Verify the second owner can access the pharmacy', async () => {
        const ownerContext = await browser.newContext({ baseURL });
        try {
            await useLocalServer(ownerContext, baseURL);
            const ownerPage = await ownerContext.newPage();
            await ownerPage.goto('/owner');
            await signIn(ownerPage, secondEmail);
            await expect(ownerPage).toHaveURL(/\/owner$/);
            await ownerPage.goto('/owner#pharmacies');
            await expect(ownerPage.getByRole('row').filter({ hasText: pharmacyName })).toBeVisible();
        } finally {
            await ownerContext.close();
        }
    });
});
