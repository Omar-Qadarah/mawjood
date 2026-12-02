import { request } from './laravel';

const scope = owner => owner ? '/pharmacy-operations' : '/admin';
const inventory = owner => scope(owner) + '/inventory-items';

export const listInventory = (owner, query, signal) => request(inventory(owner), { query, signal });
export const listExpiringBatches = (owner, query) => request(scope(owner) + '/inventory-batches/expiring', { query });
export const getListing = (owner, id) => request(inventory(owner) + '/' + id);
export const listListingMedicines = (owner, query) =>
    request(owner ? '/pharmacy-operations/inventory-catalog' : '/admin/medicines', { query });
export const saveListing = (owner, id, body) =>
    request(inventory(owner) + (id ? '/' + id : ''), { method: id ? 'PATCH' : 'POST', body });
export const removeListing = (owner, id) => request(inventory(owner) + '/' + id, { method: 'DELETE' });
export const receiveStock = (owner, id, body) => request(inventory(owner) + '/' + id + '/receipts', { method: 'POST', body });
export const adjustStock = (owner, id, batchId, body) =>
    request(inventory(owner) + '/' + id + '/batches/' + batchId + '/adjustments', { method: 'POST', body });
