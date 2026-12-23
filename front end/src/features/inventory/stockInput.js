import { queueDraft } from '../../services/draftSync.js';
import { laravelSettings } from '../../services/laravel.js';

const lastItem = 'mawjood.last-stock-input.' + laravelSettings.accountId;

export function lastStockItem() {
    try {
        const id = Number(localStorage.getItem(lastItem));
        return Number.isSafeInteger(id) && id > 0 ? id : null;
    } catch { return null; }
}

function key(item) {
    return 'mawjood.stock-input.' + laravelSettings.accountId + '.' +
        (item ? item.pharmacyId + '.' + item.id : 'create');
}

function snapshot(item, batch) {
    return JSON.stringify([item?.price, item?.listed, batch?.onHand, batch?.held, batch?.expiry]);
}

export function resumeStock(item, branch) {
    if (!laravelSettings.accountId) return null;
    try {
        const draft = JSON.parse(localStorage.getItem(key(item)));
        if (!item && branch && draft?.pharmacy && String(branch) !== String(draft.pharmacy)) return null;
        if (!draft || !(item ? ['batch', 'price', 'status'] : ['create']).includes(draft.kind)) return null;
        const batch = draft.batchId ? item?.batches.find(row => row.id === draft.batchId) : null;
        if ((draft.batchId && !batch) || draft.snapshot !== snapshot(item, batch)) return null;
        return { kind: draft.kind, item, batch, draft };
    } catch {
        return null;
    }
}

export function storeStock(edit, values) {
    if (!laravelSettings.accountId) return;
    const { kind, item, batch } = edit;
    if (!['create', 'price', 'status', 'batch'].includes(kind)) return;
    const slot = 'stock.' + (item ? item.pharmacyId + '.' + item.id : 'create');
    if (!values) {
        localStorage.removeItem(key(item));
        queueDraft(slot);
        if (lastStockItem() === item?.id) localStorage.removeItem(lastItem);
        return;
    }
    localStorage.setItem(key(item), JSON.stringify({
        kind, batchId: batch?.id, snapshot: snapshot(item, batch), ...values,
    }));
    queueDraft(slot);
    if (item) localStorage.setItem(lastItem, String(item.id));
    else localStorage.removeItem(lastItem);
}
