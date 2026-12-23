import { queueDraft } from '../services/draftSync.js';
import { isReservationId, reservationSelectionUrl } from './reservationSelection';

const guestKey = 'mawjood.reservation-drafts';
const account = window.mawjood.settings.accountId;
const storageKey = account ? guestKey + '.' + account : guestKey;

// Guest selections stay in this tab. Migrate older account drafts once.
if (account) {
    try {
        const legacy = sessionStorage.getItem(storageKey);
        const guest = sessionStorage.getItem(guestKey);
        if (legacy || guest) {
            const saved = JSON.parse(localStorage.getItem(storageKey));
            localStorage.setItem(storageKey, JSON.stringify({ ...JSON.parse(legacy), ...saved, ...JSON.parse(guest) }));
            for (const id of Object.keys({ ...JSON.parse(legacy), ...JSON.parse(guest) })) queueDraft('booking.' + id);
            sessionStorage.removeItem(storageKey);
            sessionStorage.removeItem(guestKey);
        }
    } catch { /* Restricted browser storage. Keep the original selection. */ }
}

function storage() {
    return account ? localStorage : sessionStorage;
}

export function readReservationDrafts(scope = '') {
    try {
        const stored = JSON.parse(storage().getItem(storageKey + scope) ?? (scope ? null : sessionStorage.getItem(storageKey)));
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
        const drafts = {};
        for (const [pharmacy, draft] of Object.entries(stored)) {
            if (!isReservationId(pharmacy) || !Array.isArray(draft?.items)) continue;
            const items = draft.items.filter(item => isReservationId(item?.id)
                && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 4294967295);
            const uniqueItems = [...new Map(items.map(item => [String(item.id), {
                id: item.id, name: typeof item.name === 'string' ? item.name : '', quantity: item.quantity,
            }])).values()];
            if (uniqueItems.length) drafts[pharmacy] = { name: String(draft.name ?? ''), items: uniqueItems, requestKey: draft.requestKey };
        }
        return drafts;
    } catch {
        return {};
    }
}

export function saveReservationDraft(pharmacy, name, items, scope = '', requestKey) {
    const drafts = readReservationDrafts(scope);
    if (items.length) drafts[pharmacy] = { name, items, requestKey };
    else delete drafts[pharmacy];

    if (Object.keys(drafts).length) storage().setItem(storageKey + scope, JSON.stringify(drafts));
    else storage().removeItem(storageKey + scope);
    if (account) queueDraft('booking.' + pharmacy + scope.replace('.direct.', '.'));
    if (scope) return drafts;
    window.dispatchEvent(new Event('mawjood:drafts'));
    return drafts;
}

export function addToReservationDraft(pharmacy, name, listing, medicine, available) {
    const items = readReservationDrafts()[pharmacy]?.items ?? [];
    const index = items.findIndex(item => String(item.id) === String(listing));
    const quantity = (items[index]?.quantity ?? 0) + 1;
    if (!Number.isInteger(available) || quantity > Math.min(available, 4294967295)) throw new Error('stock-limit');

    const item = { id: listing, name: medicine, quantity };
    if (index === -1) items.push(item);
    else items[index] = item;
    return { drafts: saveReservationDraft(pharmacy, name, items), quantity };
}

// Include direct bookings in the resume bar without merging them into a separate cart.
export function resumableDrafts() {
    const drafts = readReservationDrafts();
    if (!account) return drafts;
    const prefix = storageKey + '.direct.';
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key?.startsWith(prefix)) continue;
            const listing = key.slice(prefix.length);
            if (!isReservationId(listing)) continue;
            for (const [pharmacy, draft] of Object.entries(readReservationDrafts('.direct.' + listing))) {
                drafts[pharmacy + ':' + listing] = { ...draft, pharmacy, listing };
            }
        }
    } catch { /* The session draft can still be shown. */ }
    return drafts;
}

export function reviewDraftUrl(pharmacy, draft, lang) {
    if (draft.listing) return reservationSelectionUrl({ pharmacy: draft.pharmacy, listing: draft.listing, lang });
    return reservationSelectionUrl({ pharmacy, listing: draft.items[0].id, draft: '1', lang });
}
