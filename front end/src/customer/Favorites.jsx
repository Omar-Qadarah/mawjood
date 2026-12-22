import { createPortal } from 'react-dom';
import { useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router';
import CustomerDialog from './CustomerDialog';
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

function refresh(event) {
    if (event?.type === 'storage' && event.key && event.key !== key) return;
    entries = read();
    listeners.forEach(notify => notify());
}

function subscribe(notify) {
    if (!listeners.size) {
        window.addEventListener('storage', refresh);
        window.addEventListener('pageshow', refresh);
    }
    listeners.add(notify);
    return () => {
        listeners.delete(notify);
        if (!listeners.size) {
            window.removeEventListener('storage', refresh);
            window.removeEventListener('pageshow', refresh);
            entries = undefined;
        }
    };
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
    if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) return null;
    const label = ar ? 'المفضلة' : 'Favorite';
    function toggle() {
        try {
            const next = read();
            if (active) next.delete(identity);
            else next.set(identity, { type, id: Number(id), name, detail, names });
            localStorage.setItem(key, JSON.stringify([...next.values()]));
            refresh();
        } catch { setFailed(true); }
    }
    return <>
        <button type="button" className="mw-heart" aria-pressed={active} onClick={toggle}
            aria-label={[label, name, detail].filter(Boolean).join(' · ')}
            title={active ? (ar ? 'إزالة من المفضلة' : 'Remove from favorites') : (ar ? 'إضافة للمفضلة' : 'Add to favorites')}>
            <Heart filled={active} />
        </button>
        {failed && <Toast error onDismiss={() => setFailed(false)}>{ar ? 'تعذّر حفظ المفضلة على هذا المتصفح.' : 'Could not save favorites in this browser.'}</Toast>}
    </>;
}

export function Favorites({ language }) {
    const { key: page } = useLocation();
    const [opened, setOpened] = useState(null);
    const items = useSyncExternalStore(subscribe, snapshot);
    const ar = language === 'ar';
    const title = ar ? 'المفضلة' : 'Favorites';
    return <>
        <button className="mw-saved" type="button" aria-label={title} title={title} aria-haspopup="dialog" onClick={() => setOpened(page)}>
            <Heart filled={items.size > 0} /><span>{title}</span>
        </button>
        {opened === page && createPortal(<CustomerDialog title={title} onClose={() => setOpened(null)}>
            <div className="mw-saved-list">
                <p>{ar ? 'محفوظة في هذا المتصفح' : 'Saved in this browser'}</p>
                {!items.size && <p>{ar ? 'اضغط على القلب بجانب دواء أو صيدلية لحفظها هنا.' : 'Use the heart on a medicine or pharmacy to save it here.'}</p>}
                {['medicine', 'pharmacy'].map(type => {
                    const group = [...items.values()].filter(item => item.type === type).reverse();
                    const drug = type === 'medicine';
                    if (!group.length) return null;
                    return <section key={type}>
                        <h3>{drug ? (ar ? 'الأدوية' : 'Medicines') : (ar ? 'الصيدليات' : 'Pharmacies')}</h3>
                        {group.map(item => {
                            const localized = item.names?.[language];
                            const name = typeof localized === 'string' && localized ? localized : item.name;
                            return <div className="mw-saved-row" key={item.id}>
                            <a onClick={() => setOpened(null)} href={drug
                                ? '/search?' + new URLSearchParams({ lang: language, medicine_id: item.id, search: name, in_stock: 1, radius: 'all' })
                                : '/pharmacies/' + item.id + '?lang=' + language}>
                                <bdi>{name}</bdi>
                                {typeof item.detail === 'string' && item.detail && <small><bdi>{item.detail}</bdi></small>}
                            </a>
                            <Favorite {...item} name={name} language={language} />
                            </div>;
                        })}
                    </section>;
                })}
            </div>
            <button type="button" className="mw-draft-action" onClick={() => setOpened(null)}>{ar ? 'إغلاق' : 'Close'}</button>
        </CustomerDialog>, document.body)}
    </>;
}
