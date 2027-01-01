import { useState, useSyncExternalStore } from 'react';
import { store, replaceFavorites, selectFavorites } from '../state/store';
import Toast from '../components/Toast';

const key = 'mawjood.favorites.v1.' + (window.mawjood.settings.accountId ?? 'guest');
let readers = 0;

function read() {
    try {
        const data = JSON.parse(localStorage.getItem(key) || '[]');
        return new Map(data.filter(item => ['medicine', 'pharmacy'].includes(item?.type)
            && Number.isSafeInteger(item.id) && item.id > 0 && typeof item.name === 'string')
            .map(item => [item.type + item.id, item]));
    } catch { return new Map(); }
}

function snapshot() {
    return selectFavorites(store.getState());
}

const { accountId } = window.mawjood.settings;
const endpoint = '/api/v1/favorites';
const signalKey = key + '.changed';
let state = accountId ? 'loading' : 'ready';
let loading;
let pending = 0;
let stale = false;

function publish(items = snapshot()) {
    store.dispatch(replaceFavorites({ items: [...items.values()], status: state }));
}
publish(read());

async function request(data) {
    const response = await fetch(endpoint, {
        method: data ? 'PUT' : 'GET',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]').content },
        body: data && JSON.stringify(data),
        cache: 'no-store',
        keepalive: Boolean(data),
    });
    if (!response.ok) throw Error('Favorites request failed');
    if (!data) return response.json();
}

export function refresh(event) {
    if (event?.type === 'storage' && event.key !== (accountId ? signalKey : key)) return;
    if (!accountId) {
        publish(read());
        return;
    }
    if (pending) { stale = true; return; }
    if (loading) {
        if (event?.type === 'storage') stale = true;
        return loading;
    }
    loading = (async () => {
        let items;
        try {
            const old = [...read().values()].map(({ type, id }) => ({ type, id }));
            while (old.length) {
                await request({ items: old.splice(0, 100), import: true });
                if (!old.length) localStorage.removeItem(key);
            }
            const data = await request();
            items = new Map(data.map(item => [item.type + item.id, item]));
            state = 'ready';
        } catch {
            state = 'error';
        } finally {
            loading = null;
            publish(items);
            if (stale) { stale = false; refresh(); }
        }
    })();
    return loading;
}

function subscribe(notify) {
    if (++readers === 1) {
        window.addEventListener('storage', refresh);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        if (state !== 'ready' || !accountId) refresh();
    }
    const unsubscribe = store.subscribe(notify);
    return () => {
        unsubscribe();
        if (--readers === 0) {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('online', refresh);
        }
    };
}

export function useFavorites() {
    const items = useSyncExternalStore(subscribe, snapshot);
    const status = useSyncExternalStore(subscribe, () => store.getState().favorites.status);
    return { items, status };
}

async function toggleItem(identity, item, active) {
    if (accountId) {
        if (loading || state !== 'ready') await refresh();
        if (state !== 'ready') throw Error('Unavailable');
        pending++;
        try {
            await request({ items: [{ type: item.type, id: item.id }], remove: active });
            try { localStorage.setItem(signalKey, String(Date.now())); } catch { /* Optional tab sync */ }
        } finally {
            pending--;
            if (!pending && stale) { stale = false; refresh(); }
        }
    }
    const next = accountId ? new Map(snapshot()) : read();
    if (active) next.delete(identity);
    else next.set(identity, item);
    if (!accountId) localStorage.setItem(key, JSON.stringify([...next.values()]));
    publish(next);
}

function Heart({ filled }) {
    return <svg width="21" height="21" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21 3.5 12.5C-2 6.5 6.5-1 12 5.5 17.5-1 26 6.5 20.5 12.5Z" />
    </svg>;
}

export function Favorite({ type, id, name, names, detail = '', language }) {
    const [failed, setFailed] = useState(false);
    const ar = language === 'ar';
    const identity = type + id;
    const active = useSyncExternalStore(subscribe, () => snapshot().has(identity));
    const label = ar ? 'المفضلة' : 'Favorite';
    const [busy, setBusy] = useState(false);
    if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) return null;
    async function toggle(event) {
        const icon = event.currentTarget.querySelector('svg');
        if (icon && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            icon.animate([{ scale: 1 }, { scale: active ? .72 : 1.27 }, { scale: 1 }],
                { id: 'favorite-toggle', duration: 230, easing: 'ease-out' });
        }
        setFailed(false);
        setBusy(true);
        try {
            const item = { type, id: Number(id), name, detail, names };
            await toggleItem(identity, item, active);
            window.dispatchEvent(new CustomEvent('mawjood:favorite', { detail: { identity, removed: active, item, undo: () => toggleItem(identity, item, false) } }));
        }
        catch { setFailed(true); }
        finally { setBusy(false); }
    }
    return <>
        <button type="button" className="mw-heart" aria-pressed={active} disabled={busy} onClick={toggle}
            aria-label={[label, name, detail].filter(Boolean).join(' · ')}
            title={active ? (ar ? 'إزالة من المفضلة' : 'Remove from favorites') : (ar ? 'إضافة للمفضلة' : 'Add to favorites')}>
            <Heart filled={active} />
        </button>
        {failed && <Toast error onDismiss={() => setFailed(false)}>{ar ? 'تعذّر حفظ المفضلة.' : 'Could not save favorites.'}</Toast>}
    </>;
}
