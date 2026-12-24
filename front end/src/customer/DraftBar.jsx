import DraftStatus from '../components/DraftStatus.jsx';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { resumableDrafts, reviewDraftUrl } from './reservationDraft';
import CustomerDialog from './CustomerDialog';

function DraftLinks({ language }) {
    const [drafts, setDrafts] = useState(resumableDrafts);
    const [open, setOpen] = useState(false);
    const ar = language === 'ar';
    const [leaving, setLeaving] = useState(false);
    useEffect(() => {
        let timer;
        function refresh() {
            clearTimeout(timer);
            const next = resumableDrafts();
            const empty = !Object.keys(next).length;
            if (empty) setOpen(false);
            if (empty && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
                setLeaving(true);
                timer = setTimeout(() => setDrafts(next), 160);
            } else {
                setLeaving(false);
                setDrafts(next);
            }
        }
        function sync(event) {
            if (event.key?.startsWith('mawjood.reservation-drafts.')) refresh();
        }
        window.addEventListener('storage', sync);
        window.addEventListener('mawjood:drafts', refresh);
        window.addEventListener('pageshow', refresh);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('storage', sync);
            window.removeEventListener('mawjood:drafts', refresh);
            window.removeEventListener('pageshow', refresh);
        };
    }, []);
    const rows = Object.entries(drafts);
    const [hidden, setHidden] = useState(false);
    const contents = JSON.stringify(rows.map(([id, row]) => [id, row.items.map(item => [item.id, item.quantity])]));
    useEffect(() => {
        setHidden(false);
        if (open || !rows.length) return;
        const timer = setTimeout(() => setHidden(true), 2000);
        return () => clearTimeout(timer);
    }, [contents, rows.length, open]);

    if (!rows.length || hidden) return null;
    const [id, draft] = rows[0];
    const total = rows.reduce((sum, [, row]) => sum + row.items.reduce((n, item) => n + item.quantity, 0), 0);
    const title = ar ? 'مسودات الحجز' : 'Reservation drafts';
    const review = ar ? 'استكمال الحجز' : 'Resume reservation';
    return <>
        <div className="mw-bar-space" aria-hidden="true" />
        <aside className="mw-draft-bar" inert={leaving} data-leaving={leaving || undefined} aria-label={title}>
            <span className="mw-draft-count" key={total}>{total.toLocaleString(ar ? 'ar-JO' : 'en')}</span>
            <div className="mw-bar-caption"><bdi>{rows.length === 1 ? draft.name : title}</bdi><DraftStatus language={language} /></div>
            {rows.length === 1
                ? <a className="mw-draft-action" href={reviewDraftUrl(id, draft, language)}>{review}</a>
                : <button className="mw-draft-action" type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
                    {ar ? 'اختر الصيدلية' : 'Choose pharmacy'}
                </button>}
        </aside>
        {open && <CustomerDialog title={title} onClose={() => setOpen(false)}>
            <div className="mw-saved-list">
                {rows.map(([pharmacy, row]) => <div key={pharmacy} className="mw-saved-row">
                    <a href={reviewDraftUrl(pharmacy, row, language)}><bdi>{row.name}</bdi>
                        <small>{row.items.map(item => item.name).join(' · ')}</small>
                    </a>
                </div>)}
            </div>
            <button className="mw-draft-action" type="button" onClick={() => setOpen(false)}>{ar ? 'إغلاق' : 'Close'}</button>
        </CustomerDialog>}
    </>;
}

export default function DraftBar({ language }) {
    const { pathname } = useLocation();
    if (!['/', '/search', '/pharmacy-directory', '/medicine-directory'].includes(pathname)
        && !/^\/pharmacies\/\d+$/.test(pathname)) return null;
    return <DraftLinks key={pathname} language={language} />;
}
