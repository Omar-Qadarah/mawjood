import { request } from './laravel';

const customerReservations = '/reservations';

export const listCustomerReservations = (query, signal) => request(customerReservations, { query, signal });
export const getCustomerReservation = (id, signal) => request(customerReservations + '/' + id, { signal });
export const rateReservationPharmacy = (id, score, comment) => request(customerReservations + '/' + id + '/rating', {
    method: 'POST', body: { score, comment: comment?.trim() || undefined },
});
export const getPharmacyReservationStock = (pharmacyId, query, signal) =>
    request('/pharmacies/' + pharmacyId + '/medicines', { query, signal });
export const quoteReservation = (body, signal) => request(customerReservations + '/quote', { method: 'POST', body, signal });
export const createReservation = body => request(customerReservations, { method: 'POST', body });
export const attachPickupDocuments = (id, prescriptionId) => request(customerReservations + '/' + id + '/pickup-documents', {
    method: 'POST', body: { prescription_id: prescriptionId },
});
export const getPickupCode = (id, signal, cash = false) => request(customerReservations + '/' + id + '/pickup-code', {
    method: 'POST', signal, body: cash ? { payment_method: 'cash' } : undefined,
});

export const cancelCustomerReservation = (id, reason) => request(customerReservations + '/' + id + '/cancel', { method: 'POST', body: { reason } });
