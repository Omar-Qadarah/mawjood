import { isReservationId, reservationSelectionUrl } from './reservationSelection';

const storageKey = 'mawjood.reservation-drafts';

export function readReservationDrafts() {
    try {
        const stored = JSON.parse(sessionStorage.getItem(storageKey));
        if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
        const drafts = {};
        for (const [pharmacy, draft] of Object.entries(stored)) {
            if (!isReservationId(pharmacy) || !Array.isArray(draft?.items)) continue;
            const items = draft.items.filter(item => isReservationId(item?.id)
                && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 4294967295);
            const uniqueItems = [...new Map(items.map(item => [String(item.id), {
                id: item.id, name: typeof item.name === 'string' ? item.name : '', quantity: item.quantity,
            }])).values()];
            if (uniqueItems.length) drafts[pharmacy] = { name: String(draft.name ?? ''), items: uniqueItems };
        }
        return drafts;
    } catch {
        return {};
    }
}

export function saveReservationDraft(pharmacy, name, items) {
    const drafts = readReservationDrafts();
    if (items.length) drafts[pharmacy] = { name, items };
    else delete drafts[pharmacy];

    sessionStorage.setItem(storageKey, JSON.stringify(drafts));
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

export function reviewDraftUrl(pharmacy, draft, lang) {
    return reservationSelectionUrl({ pharmacy, listing: draft.items[0].id, draft: '1', lang });
}
