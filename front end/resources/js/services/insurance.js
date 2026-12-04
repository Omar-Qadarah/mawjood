import { request } from './laravel';

const directory = '/insurance-companies';
const adminDirectory = '/admin' + directory;
const pharmacyInsurance = id => `/pharmacy-operations/pharmacies/${id}/insurance`;

export const listPublicInsurers = signal => request(directory, { signal });
export const listAdminInsurers = (query, signal) => request(adminDirectory, { query, signal });
export const saveInsurer = (id, body) => request(id ? `${adminDirectory}/${id}` : adminDirectory, { method: id ? 'PATCH' : 'POST', body });
export const getPharmacyInsurance = (id, signal) => request(pharmacyInsurance(id), { signal });
export const savePharmacyInsurance = (id, insurerIds) => request(pharmacyInsurance(id), { method: 'PATCH', body: { insurer_ids: insurerIds } });
