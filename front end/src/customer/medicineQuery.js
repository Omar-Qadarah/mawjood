import { pageSizePreference } from '../components/pageSizePreference.js';

export const distances = [2, 5, 10, 20];
export const pageSizes = [6, 12, 24];
export const preference = pageSizePreference('customer.search', pageSizes, null);

export default function medicineQuery({ filters, search, browsePharmacies, ignoreSavedLocation, searchPin, dedicatedSearch }) {
    const baseQuery = new URLSearchParams({ group_by: 'pharmacy', radius: filters.radius,
        in_stock: filters.inStock ? '1' : '0', open_now: filters.open ? '1' : '0' });
    if (search) baseQuery.set('search', search);
    if (filters.sort !== 'recommended') baseQuery.set('sort', filters.sort);
    if (browsePharmacies) baseQuery.set('browse_pharmacies', '1');
    if (filters.governorate) baseQuery.set('governorate', filters.governorate);
    if (filters.city) baseQuery.set('city', filters.city);
    if (ignoreSavedLocation) baseQuery.set('ignore_saved_location', '1');
    if (searchPin) {
        baseQuery.set('latitude', searchPin.latitude);
        baseQuery.set('longitude', searchPin.longitude);
    }
    // The pack chooser stays available when one medicine narrows the pharmacy list.
    const matchKey = dedicatedSearch && search ? baseQuery.toString() : null;

    return { matchKey, baseQuery };
}
