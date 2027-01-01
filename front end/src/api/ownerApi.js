import { medicinePackFormatters } from '../customer/medicine-pack-format.js';
import useLiveRead from '../hooks/useLiveRead.js';
import { useEffect, useState } from 'react';
import { request } from '../services/laravel.js';

const operations = '/pharmacy-operations';
const api = (path, options) => request(operations + path, options);
const digits = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman', year: 'numeric', month: '2-digit', day: '2-digit' });
const pickupTimes = ['ar-JO', 'en-JO'].map(locale => new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'Asia/Amman' }));
const localized = (ar, en) => ({ ar: ar || en || '', en: en || ar || '' });
const label = row => localized(row.name_ar, row.name_en);

function ammanDate(value) {
    if (!value) return '';
    const parts = Object.fromEntries(digits.formatToParts(new Date(value)).map(part => [part.type, part.value]));
    return [parts.year, parts.month, parts.day].join('-');
}

const arabicPack = medicinePackFormatters('ar');
const englishPack = medicinePackFormatters('en');

function pack(row, { strengthFor, sizeFor }) {
    return [strengthFor(row), sizeFor(row)].filter(Boolean).join(' · ');
}

function medicine(row) {
    const ingredient = row.ingredients || [];
    return { id: row.id, name: label(row), pack: localized(pack(row, arabicPack), pack(row, englishPack)),
        ingredient: localized(ingredient.map(value => value.ar || value.en).filter(Boolean).join(' · '),
            ingredient.map(value => value.en || value.ar).filter(Boolean).join(' · ')) };
}

function reservation(row) {
    const raw = row.packages || [];
    const moved = new Map((row.items || []).map((item, index) => [index,
        item.allocations.filter(allocation => allocation.status === 'held').reduce((sum, allocation) => sum + allocation.quantity, 0)]));
    const pickupTime = row.pickup_deadline ? new Date(row.pickup_deadline) : null;
    const minutes = Math.max(0, Math.ceil((Date.parse(row.response_deadline) - Date.now()) / 60000)) || 0;
    const time = index => pickupTime ? pickupTimes[index].format(pickupTime) : '—';
    const documentUrls = { prescription: row.prescription_image_url, identity: row.picker_id_image_url };
    const documents = row.pickup_documents_required ? Object.fromEntries(Object.entries(documentUrls).map(([kind, url]) => [kind, url ? 'received' : 'missing'])) : null;
    return { id: row.id, code: row.code, pharmacyId: row.pharmacy.id, state: row.status, minutes,
        pickup: localized(time(0), time(1)), pickupMinutes: pickupTime?.getTime() ?? 0,
        pickupCodeLocked: Boolean(row.pickup_code_locked),
        responseDeadline: row.response_deadline, pickupDeadline: row.pickup_deadline,
        priorityDocuments: row.priority_documents, heldQuantity: row.held_quantity,
        region: row.governorate, dateKey: ammanDate(row.created_at), pickupDate: ammanDate(row.pickup_deadline),
        paymentStatus: row.payment_status, refundStatus: row.refund_status, cardCents: row.card_amount_cents,
        total: Number(row.pricing?.total ?? raw.reduce((sum, value) => sum + value.quantity * Number(value.unit_price), 0)).toFixed(3),
        customer: row.customer,
        placedAt: row.created_at, history: row.status_history || [], note: row.customer_note ? localized(row.customer_note, row.customer_note) : null,
        documentUrls, documents, stockBlocked: Boolean(row.stock_blocked || row.attention_reason),
        medicines: raw.map((value, index) => {
            const entry = medicine(value);
            return { name: entry.name, pack: entry.pack, wanted: value.quantity, held: moved.get(index) ?? value.quantity };
        }),
    };
}

function listing(row) {
    return { id: row.id, medicineId: row.medicine.id, medicine: medicine(row.medicine), pharmacyId: row.pharmacy_id ?? row.pharmacy.id,
        price: row.selling_price, photo: row.photo_url, listed: row.is_listed, available: row.available_quantity, batches: (row.batches || []).map(batch => ({
            id: batch.id, code: batch.batch_no, expiry: batch.expiry_date, onHand: batch.quantity_on_hand,
            status: batch.status, available: batch.available_quantity,
            held: batch.quantity_held, purchaseCost: batch.purchase_unit_cost,
        })) };
}

function archiveRow(row) {
    const total = row.total ?? row.packages.reduce((sum, item) => sum + item.quantity * Number(item.unit_price), 0);
    return {
        id: row.id, code: row.code, pharmacyId: row.pharmacy_id, state: row.status,
        region: row.governorate, dateKey: ammanDate(row.created_at), arrived: Date.parse(row.created_at), total: Number(total).toFixed(3),
        paymentStatus: row.payment_status, refundStatus: row.refund_status,
        medicines: row.packages.map(item => ({ name: label(item) })),
    };
}

async function syncOwnerTable(path, query, ids, previous, signal) {
    let state = previous;
    do {
        state = await readOwnerChanges(path, query, ids, state, signal);
    } while (state.more && !signal.aborted);
    return state;
}

async function readOwnerChanges(path, query, ids, previous, signal) {
    const inventory = path === '/inventory-items';
    const transform = inventory ? listing : archiveRow;
    const first = await api(path, { query: { ...query, page: 1, cursor: previous?.cursor }, signal });
    const { cursor, delta, more, removed = [] } = first;
    if (delta && !first.data.length && !removed.length) return { items: previous.items, cursor, more };

    const rows = first.data.map(transform);
    for (let page = 2; page <= first.last_page; page++) {
        const result = await api(path, { query: { ...query, page }, signal });
        rows.push(...result.data.map(transform));
    }

    const replaced = new Set(removed);
    for (const row of rows) {
        if (replaced.has(row.id)) throw new Error('Duplicate table row');
        replaced.add(row.id);
    }
    if (!inventory) {
        const items = delta ? previous.items.filter(row => !replaced.has(row.id)).concat(rows) : rows;
        items.sort((a, b) => b.arrived - a.arrived || b.id - a.id);
        return { items, cursor, more };
    }
    const groups = new Map(ids.map(id => [id, []]));
    if (delta) {
        for (const row of previous.items) {
            if (!replaced.has(row.id)) groups.get(row.pharmacyId).push(row);
        }
    }
    for (const row of rows) {
        const group = groups.get(row.pharmacyId);
        if (!delta) {
            group.push(row);
            continue;
        }
        const index = group.findIndex(item => item.id > row.id);
        group.splice(index < 0 ? group.length : index, 0, row);
    }
    return { items: ids.flatMap(id => groups.get(id)), cursor, more };
}

async function pages(path, query, signal, transform) {
    const size = path === '/stock-movements' ? 100 : 500;
    const result = [];
    for (let page = 1; ; page++) {
        const response = await api(path, { query: { ...query, page, per_page: query.view ? undefined : size }, signal });
        result.push(...(transform ? response.data.map(transform) : response.data));
        if (page >= (response.meta?.last_page ?? response.last_page ?? 1)) return result;
    }
}

function useRequest(enabled, key, load, topic, unchanged) {
    const [current, setCurrent] = useState(null);

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        load(controller.signal).then(data => {
            if (!controller.signal.aborted) setCurrent({ key, data, error: null });
        }).catch(error => {
            if (!controller.signal.aborted) setCurrent({ key, data: null, error });
        });
        return () => controller.abort();
    }, [enabled, key]);

    useLiveRead(topic, enabled && current?.key === key, key, load,
        data => {
            if (!current?.error && unchanged?.(current.data, data)) return;
            setCurrent({ key, data, error: null });
        });

    return enabled && current?.key === key ? current : { data: null, error: null, loading: enabled };
}

export function useOwnedPharmacies(enabled, revision = 0, takeSites) {
    return useRequest(enabled, 'pharmacies:' + revision, async signal => {
        const { data } = await (takeSites?.(revision, signal) ?? api('/pharmacies', { signal }));
        return data.map(row => ({
            id: row.id, name: label(row), city: localized(row.city, row.city), region: row.governorate,
        }));
    }, 'sites');
}
export function useOwnerRecords({ enabled, screen, pharmacies, loadingSites, activePharmacy, medicineId, revision, payment, pagination }) {
    const ids = pharmacies.filter(pharmacy => !activePharmacy || String(pharmacy.id) === String(activePharmacy)).map(site => site.id);
    const path = screen === 'inventory' ? '/inventory-items' : screen === 'stock-history' ? '/stock-movements' : '/reservations';
    // These reads use all_owned on the server and do not need local pharmacy grouping.
    const windowed = pagination?.view === 'window';
    const allOwned = (windowed || screen === 'stock-history') && !activePharmacy;
    const key = JSON.stringify([screen, allOwned ? null : ids, medicineId, revision, payment, pagination]);
    const [snapshot, setSnapshot] = useState(null);
    const [generation, setGeneration] = useState(0);
    const scope = enabled && windowed && ids.length
        ? JSON.stringify([screen, ids, activePharmacy, payment]) : null;
    const version = revision + ":" + generation;
    const complete = Boolean(scope && snapshot?.scope === scope);
    const syncVersion = complete ? version : null;
    const readPage = async (page, signal) => {
        const query = {
            ...pagination.params, page, per_page: pagination.size, view: pagination.view,
            ...(screen === 'reservations' && payment ? { payment } : {}),
            ...(activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 }),
        };
        const response = await api(path, { query, signal });
        return { items: response.data.map(screen === 'inventory' ? listing : reservation),
            pages: response.meta.last_page, total: response.meta.total };
    };
    const records = useRequest(enabled && (ids.length > 0 || allOwned && loadingSites) && !complete, windowed ? key + generation : key, async signal => {
        if (pagination) return readPage(pagination.page, signal);
        const query = {
            ...(activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 }),
            ...(screen === 'stock-history' && medicineId ? { inventory_item_id: medicineId }
                : screen === 'today' ? { include_priorities: 1, today: 1 } : {}),
        };
        const data = await pages(path, query, signal, screen === 'stock-history' ? null : reservation);
        if (ids.length > 1 && screen !== 'stock-history') {
            const groups = new Map(ids.map(id => [id, []]));
            for (const row of data) groups.get(row.pharmacyId).push(row);
            return ids.flatMap(id => groups.get(id));
        }
        if (screen === 'stock-history') {
            const rows = new Map();
            for (const entry of data) {
                const id = entry.inventory_item_id;
                if (!rows.has(id)) rows.set(id, { id, medicineId: entry.medicine_id,
                    medicine: medicine(entry), pharmacyId: entry.pharmacy_id, movements: [] });
                rows.get(id).movements.push({ id: entry.id, kind: entry.type, code: entry.batch_no, at: entry.created_at,
                    before: Number(entry.quantity_before), after: Number(entry.quantity_after) });
            }
            return [...rows.values()];
        }
        return data;
    }, windowed ? null : screen === 'inventory' || screen === 'stock-history' ? 'inventory' : 'reservations');
    // Keep fetching across page, search and sort changes, but never expose a partial list.
    const [ready, setReady] = useState(null);
    useEffect(() => {
        if (scope && records.data) setReady(scope);
    }, [scope, records.data]);
    useEffect(() => {
        if (!scope || scope !== ready) {
            setSnapshot(null);
            return;
        }
        if (complete && snapshot.version === version) return;
        if (!complete && navigator.connection?.saveData) return;
        const controller = new AbortController();
        const query = {
            view: 'table', track: 1,
            ...(screen === 'reservations' && payment ? { payment } : {}),
            ...(activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 }),
        };
        const timer = setTimeout(async () => {
            try {
                const previous = complete ? snapshot : null;
                const { items, cursor } = await syncOwnerTable(path, query, ids, previous, controller.signal);
                if (!controller.signal.aborted) setSnapshot({ scope, items, cursor, version });
            } catch {
                if (!controller.signal.aborted && complete) setSnapshot(null);
            }
        }, complete ? 0 : 250);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [scope, ready, syncVersion, complete]);
    useLiveRead(screen === 'inventory' ? 'inventory' : 'reservations', Boolean(scope), scope,
        null, () => setGeneration(value => value + 1));
    if (complete) return { data: snapshot.items, complete: true };
    return pagination ? { ...records, data: records.data?.items, pages: records.data?.pages, total: records.data?.total } : records;
}

function samePending(previous, next) {
    return previous?.length === next.length && next.every((row, i) =>
        row.id === previous[i].id && row.code === previous[i].code && row.state === previous[i].state);
}

export function usePendingReservations(enabled, activePharmacy) {
    const query = { view: 'pending_codes', ...(activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 }) };
    return useRequest(enabled, JSON.stringify(query), async signal => {
        const rows = await pages('/reservations', query, signal);
        return rows.map(row => ({ id: row.id, code: row.code, state: row.status }));
    }, 'reservations', samePending);
}

export function useOwnerWeek({ enabled, activePharmacy, region, day, page, revision }) {
    const query = { view: 'week', day: day || undefined, page, per_page: 5, governorate: region || undefined,
        ...(activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 }) };
    return useRequest(enabled, JSON.stringify([query, revision]), signal => api('/reservations', { query, signal }), 'reservations');
}

export function useOwnerDetail({ enabled, inventory, selected, revision, takeOwnerDetail }) {
    const key = JSON.stringify([inventory, selected, revision]);
    return useRequest(enabled && Boolean(selected), key, async signal => {
        const path = inventory ? '/inventory-items/' : '/reservations/';
        const first = revision === 0 ? takeOwnerDetail?.({ inventory, selected }, signal) : undefined;
        const { data } = await (first ?? api(path + selected, { signal }));
        return inventory ? listing(data) : reservation(data);
    }, inventory ? 'inventory' : 'reservations');
}

export function useOwnerCatalog(enabled, pharmacyId, query) {
    return useRequest(enabled && Boolean(pharmacyId), JSON.stringify([pharmacyId, query]), async signal => {
        const result = await api('/inventory-catalog', { query: { pharmacy_id: pharmacyId, search: query }, signal });
        return result.data.map(medicine);
    });
}

const declineReasons = { stock: 'insufficient_stock', package: 'medicine_unavailable', other: 'other' };

export function decideReservation(id, status, reason, pickup) {
    if (status === 'cancelled') {
        return api('/reservations/' + id + '/cancel', { method: 'POST' });
    }
    if (status === 'completed') {
        return api('/reservations/' + id + '/complete', { method: 'POST', body: { pickup_code: pickup.code, originals_verified: pickup.originals } });
    }
    return api('/reservations/' + id, { method: 'PATCH', body: {
        status, ...(status === 'rejected' ? { decline_reason_code: declineReasons[reason] } : {}),
    } });
}

export async function saveInventory({ kind, item, previous, batch, photo, requestKey }) {
    const path = '/inventory-items';
    const receipt = value => ({ batch_no: value.code, expiry_date: value.expiry,
        quantity: value.onHand, purchase_unit_cost: value.purchaseCost });
    const listingFields = { selling_price: item.price, is_listed: item.listed };
    if (kind === 'photo' || kind === 'delete-photo') {
        const url = path + '/' + item.id + '/photo';
        if (kind === 'delete-photo') await api(url, { method: 'DELETE' });
        else {
            const file = await fetch(photo).then(response => response.blob());
            const body = new FormData();
            body.append('image', file, 'medicine-photo.' + ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' })[file.type]);
            await api(url, { method: 'POST', body });
        }
        return item.id;
    }
    if (kind === 'create') {
        const result = await api(path, { method: 'POST', body: {
            ...listingFields, pharmacy_id: item.pharmacyId, medicine_id: item.medicineId, first_batch: receipt(item.batches[0]),
        } });
        return result.data.id;
    }
    if (kind === 'price' || kind === 'status') {
        await api(path + '/' + item.id, { method: 'PATCH', body: {
            ...listingFields, expected_price: previous.price, expected_listed: previous.listed,
        } });
    } else if (kind === 'batch' && batch) {
        const updated = item.batches.find(entry => entry.id === batch.id);
        const quantity = updated.onHand - batch.onHand;
        if (quantity) await api(path + '/' + item.id + '/batches/' + batch.id + '/adjustments', { method: 'POST', body: {
            quantity, expected_on_hand: batch.onHand, reason: 'Stock count correction', request_key: requestKey ?? crypto.randomUUID(),
        } });
    } else if (kind === 'batch') {
        await api(path + '/' + previous.id + '/receipts', { method: 'POST', body: {
            ...receipt(item.batches.at(-1)), request_key: requestKey ?? crypto.randomUUID(),
        } });
    }
    return item.id;
}

export { ammanDate };
