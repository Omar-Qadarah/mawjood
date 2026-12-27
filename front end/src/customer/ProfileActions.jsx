import { useEffect, useState } from 'react';
import Toast from '../components/Toast';

const historyKey = 'mawjood.viewed.' + (window.mawjood.settings.accountId ?? 'guest');
const valid = row => ['medicine', 'pharmacy'].includes(row?.type) &&
    /^[1-9]\d{0,18}$/.test(row.id) && typeof row.name === 'string';

export function readViews() {
    try {
        return JSON.parse(sessionStorage.getItem(historyKey) || '[]').filter(valid).slice(0, 6);
    } catch { return []; }
}

function path(type, id, language) {
    return type === 'medicine' ? '/medicine-directory?catalog_item=' + id + '&lang=' + language
        : '/pharmacies/' + id + '?lang=' + language;
}

export function ShareProfile({ type, id, name, language, pack, iconsOnly = false }) {
    const [feedback, setFeedback] = useState(null);
    const ar = language === 'ar';
    const shareLabel = ar ? 'مشاركة' : 'Share';
    const copyLabel = ar ? 'نسخ الرابط' : 'Copy link';
    const url = location.origin + path(type, id, language);
    useEffect(() => {
        const row = { type, id: String(id), name };
        if (!valid(row) || !name) return;
        if (pack) {
            const { photo_url, generic_name_ar, generic_name_en, pack_size, pack_unit } = pack;
            row.pack = { photo_url, generic_name_ar, generic_name_en, pack_size, pack_unit };
        }
        const previous = readViews().filter(x => x.type !== type || String(x.id) !== row.id);
        try { sessionStorage.setItem(historyKey, JSON.stringify([row, ...previous].slice(0, 6))); }
        catch { /* Private browsing may disable storage. */ }
    }, [type, id, name, pack]);

    async function share(native) {
        if (native && navigator.share) {
            try { await navigator.share({ title: name, url }); return; }
            catch (error) { if (error.name === 'AbortError') return; }
        }
        try {
            await navigator.clipboard.writeText(url);
            setFeedback('copied');
        } catch { setFeedback('manual'); }
    }

    return <>
        {(navigator.share || (iconsOnly && type === "medicine")) && <button type="button" className="mw-context-action" aria-label={shareLabel} title={iconsOnly ? shareLabel : undefined} onClick={() => share(true)}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2" />
            </svg>{!iconsOnly && shareLabel}
        </button>}
        <button type="button" className="mw-context-action mw-copy-link" aria-label={copyLabel}
            title={iconsOnly ? copyLabel : undefined} onClick={() => share(false)}>
            {iconsOnly ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <rect x="8" y="8" width="13" height="13" rx="3" />
                <path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1" />
            </svg> : copyLabel}
        </button>
        {feedback === 'copied' && <Toast onDismiss={() => setFeedback(null)}>{ar ? 'تم نسخ الرابط' : 'Link copied'}</Toast>}
        {feedback === 'manual' && <input dir="ltr" readOnly value={url} autoFocus onFocus={e => e.target.select()}
            aria-label={ar ? 'انسخ الرابط' : 'Copy link'} onBlur={() => setFeedback(null)} />}
    </>;
}

export function RecentViews({ language }) {
    const [views, setViews] = useState(readViews);
    if (!views.length) return null;
    const ar = language === 'ar';
    return <section className="mw-context-panel">
        <strong>{ar ? 'شاهدت مؤخرًا' : 'Recently viewed'}</strong>
        <div>{views.map(({ type, id, name }) => <a className="mw-context-action" key={type + id} href={path(type, id, language)}>
            <small>{type === 'medicine' ? (ar ? 'دواء' : 'Medicine') : (ar ? 'صيدلية' : 'Pharmacy')}</small>
            <bdi>{name}</bdi>
        </a>)}</div>
        <button type="button" className="mw-context-action" onClick={() => {
            try { sessionStorage.removeItem(historyKey); } catch { /* Storage is optional. */ }
            setViews([]);
        }}>{ar ? 'مسح السجل' : 'Clear history'}</button>
    </section>;
}
