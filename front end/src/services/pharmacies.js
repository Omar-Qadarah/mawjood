import { request } from './laravel';

const ownedPharmacies = '/pharmacy-operations/pharmacies';

export const listOwnedPharmacies = (query, signal) => request(ownedPharmacies + '/directory', { query, signal });
export const getOwnedPharmacy = (id, signal) => request(ownedPharmacies + '/' + id, { signal });
export const updateOwnedPharmacy = (id, body) => request(ownedPharmacies + '/' + id, { method: 'PATCH', body });
export const registerPharmacy = body => request('/pharmacies', { method: 'POST', body });
