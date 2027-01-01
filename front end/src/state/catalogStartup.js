import { pageSizePreference } from '../components/pageSizePreference.js';
import { request } from '../services/laravel';

export const catalogSize = pageSizePreference('customer.medicines', [12, 24, 48, 96], null);
let pending;
let requested = false;

// Overlap the first public read with loading the directory UI. Consume it once, even on error.
export function startCatalog(language) {
    if (requested || window.location.pathname !== '/medicine-directory') return;
    const size = catalogSize.read();
    const query = { lang: language, page: '1' };
    if (size) query.per_page = String(size);
    const response = request('/medicines/catalog', { query });
    response.catch(() => {}); // RTK Query will deliver the error after the component loads.
    pending = { query, response };
    setTimeout(() => { pending = undefined; }, 10000);
}

export function readCatalog(query, signal) {
    requested = true;
    const first = pending;
    pending = undefined;
    if (first && JSON.stringify(query) === JSON.stringify(first.query)) return first.response;
    return request('/medicines/catalog', { query, signal });
}
