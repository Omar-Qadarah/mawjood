import { expect, test } from 'playwright/test';
import { login } from './browserSessions.js';

test.beforeEach(async ({ page, baseURL }) => {
    await page.route('**/*', route => route.request().url().startsWith(baseURL + '/') ? route.continue() : route.abort());
});

test('mobile home keeps initial search and navigation requests together', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const startup = new Set();
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (/\/build\/assets\/.*\.(js|css)$/.test(path)) startup.add(path);
    });
    await page.goto('/?lang=ar');
    await expect(page.locator('.reference-hero-copy input:not([type=hidden])').first()).toBeVisible();
    expect(startup.size).toBeLessThanOrEqual(25);
});

test('booking history loads independently of catalog and checkout pages', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page, 'customer');
    const scripts = [];
    const reads = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (request.resourceType() === 'script') scripts.push(path);
        if (path === '/api/v1/auth/me' || path === '/api/v1/reservations') reads.push(path);
    });
    await page.goto('/my-reservations?lang=en');
    await expect(page.locator('.booking-history > .customer-bookings-list[aria-busy=false]')).toBeVisible();
    expect(reads).toEqual(['/api/v1/reservations']);
    expect(scripts.filter(path => /\/(ReservationPage|CustomerSearchPage|MedicineSearchInput)-/.test(path))).toEqual([]);
});
