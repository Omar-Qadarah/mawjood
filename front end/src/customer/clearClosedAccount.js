import { clearRecent, pharmacyKey } from './recentSearches.js';

export function clearClosedAccount(id) {
    if (!id) return;
    clearRecent();
    clearRecent(pharmacyKey);
    const cart = 'mawjood.reservation-drafts.' + id;
    const favorites = 'mawjood.favorites.v1.' + id;
    const exact = new Set([cart, favorites, favorites + '.changed', 'mawjood.viewed.' + id, 'mawjood.customer.alerts.' + id]);
    const prefixes = [cart + '.', 'mawjood.sync.' + id + '.', 'mawjood.stock-input.' + id + '.'];
    for (const area of ['sessionStorage', 'localStorage']) {
        try {
            const storage = window[area];
            for (const key of Object.keys(storage)) {
                if (exact.has(key) || prefixes.some(prefix => key.startsWith(prefix))) storage.removeItem(key);
            }
        } catch { /* Storage can be disabled. The server has already closed the account. */ }
    }
}
