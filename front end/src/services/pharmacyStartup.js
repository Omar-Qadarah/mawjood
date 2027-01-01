import { startDetail } from './detailStartup.js';
import { pageSizePreference } from '../components/pageSizePreference.js';
import { searchPharmacies } from './pharmacyDirectory';

export const preference = pageSizePreference('customer.pharmacies', [12, 24, 48, 96], null);
export const defaults = { governorate: '', city: '', search: '', open_now: false, sort: '' };

export function initialFilters(governorate) {
    return { ...defaults, governorate, per_page: preference.read() ?? undefined };
}

export function startPharmacies(language, governorate, ignoreSaved, navigationSignal) {
    const params = { ...initialFilters(governorate), page: 1, ignore_saved_location: ignoreSaved };
    return startDetail(
        signal => searchPharmacies(language, params, signal),
        filters => JSON.stringify(params) === JSON.stringify(filters),
        navigationSignal,
    );
}
