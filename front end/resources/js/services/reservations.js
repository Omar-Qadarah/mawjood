import { request } from './laravel';

const operations = owner => owner ? '/pharmacy-operations/reservations' : '/admin/reservations';
const customerReservations = '/reservations';

export const listReservations = (owner, query, signal) => request(operations(owner), { query, signal });
export const getReservationDetails = (owner, id, signal) => request(operations(owner) + '/' + id, { signal });
export const reviewReservation = (owner, id, body) => request(operations(owner) + '/' + id, { method: 'PATCH', body });
export const completeReservation = (owner, id, body) => request(operations(owner) + '/' + id + '/complete', { method: 'POST', body });
export const cancelReservation = (owner, id, body) => request(operations(owner) + '/' + id + '/cancel', { method: 'POST', body });
export const listCustomerReservations = (query, signal) => request(customerReservations, { query, signal });
export const getCustomerReservation = (id, signal) => request(customerReservations + '/' + id, { signal });
export const getPharmacyReservationStock = (pharmacyId, query, signal) =>
    request('/pharmacies/' + pharmacyId + '/medicines', { query, signal });
export const quoteReservation = body => request(customerReservations + '/quote', { method: 'POST', body });
export const createReservation = body => request(customerReservations, { method: 'POST', body });
export const attachPickupDocuments = (id, prescriptionId) => request(customerReservations + '/' + id + '/pickup-documents', {
    method: 'POST', body: { prescription_id: prescriptionId },
});
export const getPickupCode = id => request(customerReservations + '/' + id + '/pickup-code', { method: 'POST' });

export const cancelCustomerReservation = (id, reason) => request(customerReservations + '/' + id + '/cancel', { method: 'POST', body: { reason } });
