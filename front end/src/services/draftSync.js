// The server snapshot travels with the signed-in document. Never replay a business action.
let account, prefix, cart, stock, pointer;
const timers = new Map();
const busy = new Set();
const versions = new Map();
const valid = /^(?:booking\.[1-9]\d*(?:\.[1-9]\d*)?|stock\.(?:create|[1-9]\d*\.[1-9]\d*))$/;

const states = new Map();
const listeners = new Set();
export function subscribeSync(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function report(slot, state) {
    if (state === states.get(slot)) return;
    if (state) states.set(slot, state);
    else states.delete(slot);
    for (const listener of listeners) listener();
}

export function syncState(slot) {
    if (slot) return states.get(slot) || '';
    const all = new Set(states.values());
    return ['conflict', 'local', 'waiting', 'saving', 'saved'].find(state => all.has(state)) || '';
}

function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function save(key, value) {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
}

function cartKey(listing) {
    return listing ? cart + '.direct.' + listing : cart;
}

function content(slot) {
    const [type, pharmacy, listing] = slot.split('.');
    return type === 'booking' ? read(cartKey(listing))?.[pharmacy] ?? null : read(stock + slot.slice(6));
}

function restore(slot, value) {
    const [type, pharmacy, listing] = slot.split('.');
    if (type === 'booking') {
        const key = cartKey(listing);
        const entries = read(key) || {};
        if (value) entries[pharmacy] = value;
        else delete entries[pharmacy];
        save(key, Object.keys(entries).length ? entries : null);
    } else {
        save(stock + slot.slice(6), value);
        if (value) save(pointer, listing ? Number(listing) : null);
        else if (String(read(pointer)) === listing) save(pointer, null);
    }
}

function schedule(slot, delay) {
    clearTimeout(timers.get(slot));
    timers.set(slot, setTimeout(() => flush(slot), delay));
}

export function queueDraft(slot) {
    if (!account || !valid.test(slot)) return;
    const previous = read(prefix + slot);
    if (previous?.conflict) {
        notify(slot, true);
        return;
    }
    const base = versions.has(slot) ? versions.get(slot) : previous?.base ?? null;
    save(prefix + slot, { base, version: crypto.randomUUID(), pending: true });
    report(slot, navigator.onLine ? 'saving' : 'waiting');
    schedule(slot, content(slot) ? 450 : 0);
}

function notify(slot, conflict) {
    report(slot, conflict ? 'conflict' : 'local');
    window.dispatchEvent(new CustomEvent('mawjood:draft-notice', { detail: { slot, conflict } }));
}

async function flush(slot) {
    timers.delete(slot);
    if (busy.has(slot) || !navigator.onLine || document.querySelector('[data-session-lock][open]')) return;
    const key = prefix + slot;
    const pending = read(key);
    if (!pending?.pending || pending.conflict) return;
    busy.add(slot);
    report(slot, 'saving');
    try {
        const token = document.cookie.split('; ').find(row => row.startsWith('XSRF-TOKEN='));
        const response = await fetch(window.mawjood.settings.apiBase + '/account-drafts', {
            method: 'PUT', keepalive: true,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json',
                'X-XSRF-TOKEN': decodeURIComponent(token?.slice(11) ?? '') },
            body: JSON.stringify({ account, slot, base: pending.base, version: pending.version, content: content(slot) }),
        });
        if ([401, 419].includes(response.status)) {
            report(slot, 'local');
            window.dispatchEvent(new Event('mawjood:session-required'));
            return;
        }
        const result = await response.json();
        const current = read(key);
        if (!current?.pending) return;
        if (response.status === 409) {
            save(key, { ...current, conflict: true, remote: result.version });
            notify(slot, true);
        } else if (response.ok && Object.hasOwn(result, 'version')) {
            versions.set(slot, result.version);
            if (current.version === pending.version) {
                save(key, result.version ? { base: result.version } : null);
                report(slot, result.version ? 'saved' : '');
            }
            else {
                save(key, { ...current, base: result.version });
                schedule(slot, 100);
            }
        } else notify(slot, false);
    } catch {
        if (navigator.onLine) notify(slot, false);
        else report(slot, 'waiting');
    } finally {
        busy.delete(slot);
    }
}

function eachPending(callback) {
    for (const name of Object.keys(localStorage)) {
        if (!name.startsWith(prefix)) continue;
        const slot = name.slice(prefix.length);
        if (valid.test(slot) && read(name)?.pending) callback(slot);
    }
}

export function startDraftSync(page, rows) {
    if (!page.accountId || !Array.isArray(rows)) return;
    account = page.accountId;
    prefix = 'mawjood.sync.' + account + '.';
    stock = 'mawjood.stock-input.' + account + '.';
    cart = 'mawjood.reservation-drafts.' + account;
    pointer = 'mawjood.last-stock-input.' + account;
    try {
        const customer = page.role === 'customer';
        const known = new Set();
        for (const name of Object.keys(localStorage)) {
            if (name.startsWith(prefix)) known.add(name.slice(prefix.length));
            if (!customer && name.startsWith(stock)) known.add('stock.' + name.slice(stock.length));
            if (customer && (name === cart || name.startsWith(cart + '.direct.'))) {
                const suffix = name.slice(cart.length).replace('.direct.', '.');
                for (const id of Object.keys(read(name) || {})) known.add('booking.' + id + suffix);
            }
        }
        const remote = new Map(rows.map(row => [row.slot, row]));
        // Process server rows last, oldest first, to restore the last edited stock item.
        const slots = [...[...known].filter(slot => !remote.has(slot)), ...remote.keys()];
        for (const slot of slots) {
            if (!valid.test(slot) || customer !== slot.startsWith('booking.')) continue;
            const local = read(prefix + slot);
            const row = remote.get(slot);
            const version = row?.version ?? null;
            if (local?.pending && local.version !== version) {
                versions.set(slot, local.base);
                if (local.base !== version) {
                    save(prefix + slot, { ...local, conflict: true, remote: version });
                    setTimeout(() => notify(slot, true), 500);
                } else schedule(slot, 100);
            } else if (row || local) {
                report(slot, row ? 'saved' : '');
                restore(slot, row?.content);
                versions.set(slot, version);
                save(prefix + slot, row ? { base: version } : null);
            } else if (content(slot)) queueDraft(slot);
        }
        const resume = () => eachPending(flush);
        window.addEventListener('offline', () => eachPending(slot => {
            if (states.get(slot) === 'saving') report(slot, 'waiting');
        }));
        window.addEventListener('online', resume);
        window.addEventListener('mawjood:restored', resume);
        window.addEventListener('pagehide', resume);
        document.addEventListener('visibilitychange', () => { if (document.hidden) resume(); });
    } catch { account = null; }
}

export function resolveDraft(slot, useRemote) {
    if (useRemote) {
        // The next document carries the current server version, including deletions.
        restore(slot, null);
        save(prefix + slot, null);
        window.location.reload();
    } else {
        const local = read(prefix + slot);
        if (local?.conflict) {
            versions.set(slot, local.remote);
            save(prefix + slot, { base: local.remote, version: crypto.randomUUID(), pending: true });
        }
        flush(slot);
    }
}
