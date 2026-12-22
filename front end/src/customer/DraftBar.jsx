import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { readReservationDrafts, reviewDraftUrl } from './reservationDraft';
import CustomerDialog from './CustomerDialog';

function DraftLinks({ language }) {
    const [drafts, setDrafts] = useState(readReservationDrafts);
    const [open, setOpen] = useState(false);
    const ar = language === 'ar';
    useEffect(() => {
        function refresh() { setDrafts(readReservationDrafts()); }
        window.addEventListener('mawjood:drafts', refresh);
        window.addEventListener('pageshow', refresh);
        return () => {
            window.removeEventListener('mawjood:drafts', refresh);
            window.removeEventListener('pageshow', refresh);
        };
    }, []);
    const rows = Object.entries(drafts);
    if (!rows.length) return null;
    const [id, draft] = rows[0];
    const total = rows.reduce((sum, [, row]) => sum + row.items.reduce((n, item) => n + item.quantity, 0), 0);
    const title = ar ? 'مسودات الحجز' : 'Reservation drafts';
    const review = ar ? 'مراجعة المسودة' : 'Review draft';
    return <>
        <div className="mw-bar-space" aria-hidden="true" />
        <aside className="mw-draft-bar" aria-label={title}>
            <span className="mw-draft-count">{total.toLocaleString(ar ? 'ar-JO' : 'en')}</span>
            <bdi>{rows.length === 1 ? draft.name : title}</bdi>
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
