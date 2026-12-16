import { expect } from 'playwright/test';

// IDs can advance when PHPUnit runs before the browser suite.
export async function demoListing(page) {
    const name = 'Demo Paracetamol Tablets';
    const response = await page.request.get('/api/v1/medicines/search', { params: { search: name } });
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    const listing = data.find(row => row.medicine.name_en === name && row.pharmacy.name_en === 'Mawjood Demo Stock Pharmacy');
    expect(listing, 'Seeded demo tablets at the stock pharmacy').toBeDefined();
    expect(listing.available_quantity).toBeGreaterThan(0);
    return { pharmacy: listing.pharmacy.id, listing: listing.id };
}
