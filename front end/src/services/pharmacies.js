import { request } from './laravel';

const ownedPharmacies = '/pharmacy-operations/pharmacies';
const adminPharmacies = '/admin/pharmacies';

export const getPharmacySites = () => request('/admin/pharmacy-sites');
export const getOwnedPharmacies = signal => request(ownedPharmacies, { signal });
export const listOwnedPharmacies = (query, signal) => request(ownedPharmacies + '/directory', { query, signal });
export const getOwnedPharmacy = (id, signal) => request(ownedPharmacies + '/' + id, { signal });
export const updateOwnedPharmacy = (id, body) => request(ownedPharmacies + '/' + id, { method: 'PATCH', body });
export const saveOwnedPharmacyPhoto = (id, kind, body) =>
    request(ownedPharmacies + '/' + id + '/photos/' + kind, { method: body ? 'POST' : 'DELETE', body });
export const registerPharmacy = body => request('/pharmacies', { method: 'POST', body });
export const approvePharmacy = id => request(adminPharmacies + '/' + id + '/approve', { method: 'POST' });
export const getReviewSummary = (id, signal) => request(adminPharmacies + '/' + id + '/review-summary', { signal });
export const generateReviewSummary = (id, signal) =>
    request(adminPharmacies + '/' + id + '/review-summary', { method: 'POST', signal });
