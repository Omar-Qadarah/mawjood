import { request } from './laravel';

const endpoint = '/customer/notifications';

export function listCustomerNotifications(unread, cursor, signal, category) {
    return request(endpoint, { query: { unread: unread ? 1 : 0, cursor, category: category || undefined }, signal });
}

export function updateCustomerNotifications(action, id, legacy, signal) {
    return request(id == null ? endpoint : endpoint + '/' + id, { method: 'PATCH', body: { action, legacy }, signal });
}

export async function importLegacyNotificationState(accountId, signal) {
    const key = 'mawjood.customer.alerts.' + accountId;
    let stored;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch { return; }
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return;

    const actions = { read: [], dismiss: [] };
    for (const [id, state] of Object.entries(stored)) {
        const entry = id.match(/^([1-9]\d{0,18}):(pending|confirmed|rejected|cancelled|completed|expired):/);
        if (!entry || !['read', 'removed'].includes(state)) continue;
        actions[state === 'removed' ? 'dismiss' : 'read'].push({ reservation_id: entry[1], event: entry[2] });
    }
    for (const [action, entries] of Object.entries(actions)) {
        for (let offset = 0; offset < entries.length; offset += 100) {
            await updateCustomerNotifications(action, null, entries.slice(offset, offset + 100), signal);
        }
    }
    try { if (!signal.aborted) localStorage.removeItem(key); } catch { /* Browser storage may be disabled. */ }
}
