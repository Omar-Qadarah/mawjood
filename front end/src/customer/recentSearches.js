const medicineKey = 'mawjood.recent-searches.v1';
export const pharmacyKey = 'mawjood.recent-pharmacies.v1';

export function loadRecent(key = medicineKey) {
    try {
        const record = JSON.parse(sessionStorage.getItem(key));
        if (record?.account === (window.mawjood.settings.accountId ?? null) && Array.isArray(record.terms)) {
            return record.terms.filter(term => typeof term === 'string' && term.length <= 150 && term.trim()).slice(0, 5);
        }
        clearRecent(key);
    } catch { /* Search is available even without browser storage. */ }
    return [];
}

export function clearRecent(key = medicineKey) {
    try { sessionStorage.removeItem(key); } catch { /* Storage is optional. */ }
}

export function storeRecent(terms, key = medicineKey) {
    if (!terms.length) return clearRecent(key);
    try {
        sessionStorage.setItem(key, JSON.stringify({ account: window.mawjood.settings.accountId ?? null, terms }));
    } catch { /* Keep this list in memory when storage is unavailable. */ }
}

export function withSearch(previous, term) {
    const cleaned = term.trim().replace(/\s+/g, ' ');
    if (!cleaned || cleaned.length > 150) return previous;
    return [cleaned, ...previous.filter(value => value.toLowerCase() !== cleaned.toLowerCase())].slice(0, 5);
}
