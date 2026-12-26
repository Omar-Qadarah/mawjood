import { useEffect, useState, useSyncExternalStore } from 'react';
import Toast from '../components/Toast';

const key = 'mawjood.favorites.v1.' + (window.mawjood.settings.accountId ?? 'guest');
const listeners = new Set();
let entries;

function read() {
    try {
        const data = JSON.parse(localStorage.getItem(key) || '[]');
        return new Map(data.filter(item => ['medicine', 'pharmacy'].includes(item?.type)
            && Number.isSafeInteger(item.id) && item.id > 0 && typeof item.name === 'string')
            .map(item => [item.type + item.id, item]));
    } catch { return new Map(); }
}

function snapshot() {
    return entries ??= read();
}

const { accountId } = window.mawjood.settings;
const endpoint = '/api/v1/favorites';
const signalKey = key + '.changed';
let state = accountId ? 'loading' : 'ready';
let loading;
let pending = 0;
let stale = false;

function publish() {
    listeners.forEach(notify => notify());
}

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
        entries = read();
        publish();
        return;
    }
    if (pending) { stale = true; return; }
    if (loading) {
        if (event?.type === 'storage') stale = true;
        return loading;
    }
    loading = (async () => {
        try {
            const old = [...read().values()].map(({ type, id }) => ({ type, id }));
            while (old.length) {
                await request({ items: old.splice(0, 100), import: true });
                if (!old.length) localStorage.removeItem(key);
            }
            const data = await request();
            entries = new Map(data.map(item => [item.type + item.id, item]));
            state = 'ready';
        } catch {
            state = 'error';
        } finally {
            loading = null;
            publish();
            if (stale) { stale = false; refresh(); }
        }
    })();
    return loading;
}

function subscribe(notify) {
    if (!listeners.size) {
        window.addEventListener('storage', refresh);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        if (state !== 'ready' || !accountId) refresh();
    }
    listeners.add(notify);
    return () => {
        listeners.delete(notify);
        if (!listeners.size) {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('online', refresh);
        }
    };
}

export function useFavorites() {
    const items = useSyncExternalStore(subscribe, snapshot);
    const status = useSyncExternalStore(subscribe, () => state);
    useEffect(() => { if (accountId) refresh(); }, []);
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
    entries = next;
    publish();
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
            window.dispatchEvent(new CustomEvent('mawjood:favorite', { detail: { identity, removed: active, item } }));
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

export function Favorites({ language }) {
    if (accountId) return null;
    const title = language === 'ar' ? 'المفضلة' : 'Favorites';
    return <a className="mw-saved" href={'/favorites?lang=' + language} aria-label={title}>
        <Heart /><span>{title}</span>
    </a>;
}

export function FavoriteUndo({ language }) {
    const [last, setLast] = useState(null);
    const [failed, setFailed] = useState(false);
    const ar = language === 'ar';
    useEffect(() => {
        function handle({ detail }) {
            setLast(current => detail.removed ? detail : current?.identity === detail.identity ? null : current);
        }
        window.addEventListener('mawjood:favorite', handle);
        return () => window.removeEventListener('mawjood:favorite', handle);
    }, []);
    async function undo() {
        setLast(null);
        try { await toggleItem(last.identity, last.item, false); }
        catch { setFailed(true); }
    }
    if (failed) return <Toast error onDismiss={() => setFailed(false)}>{ar ? 'تعذّر استعادة العنصر' : 'Could not restore favorite'}</Toast>;
    if (!last) return null;
    return <Toast key={last.identity} onDismiss={() => setLast(null)} detail={<bdi>{last.item.name}</bdi>}
        action={<button className="mw-toast-review" type="button" onClick={undo}>{ar ? 'تراجع' : 'Undo'}</button>}>
        {ar ? 'أُزيل من المفضلة' : 'Removed from favorites'}
    </Toast>;
}
