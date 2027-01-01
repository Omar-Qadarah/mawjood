import { startDetail } from './detailStartup';
import { pageSizePreference } from '../components/pageSizePreference.js';
import { listPharmacyMedicines } from './pharmacyDirectory';

export const defaults = { search: '', page: 1, per_page: 10, in_stock: 0, dispensing: '', sort: 'asc' };
export const pageSizes = [10, 20, 50, 100];

export const preference = pageSizePreference('customer.inventory', pageSizes);

// Start only after the router validates the page. Never reuse stock across visits or retries.
export function startInventory(url, language, navigationSignal) {
    const filters = { ...defaults, per_page: preference.read() };
    return startDetail(
        signal => listPharmacyMedicines(url, { ...filters, catalog: 1, lang: language }, signal),
        current => Object.keys(filters).every(key => current[key] === filters[key]),
        navigationSignal,
    );
}