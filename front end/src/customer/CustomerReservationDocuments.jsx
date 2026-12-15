import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useState } from 'react';
import { arabic, language } from './reservationLocale';
import './reservation-draft.css';

const Viewer = lazy(() => import('../features/reservations/ReservationDocumentViewer.jsx'));
const names = {
    prescription: arabic ? 'صورة الوصفة' : 'Prescription image',
    identity: arabic ? 'صورة الهوية' : 'ID image',
};

export default function CustomerReservationDocuments({ urls, reference }) {
    const [selected, setSelected] = useState(null);
    const source = selected && urls[selected];

    return <>
        <div className="customer-booking-document-buttons">
            {Object.keys(names).map(kind => urls[kind] && <button key={kind} type="button" className="customer-booking-button"
                aria-haspopup="dialog" onClick={() => setSelected(kind)}>
                {arabic ? 'عرض ' : 'View '}{names[kind]}
            </button>)}
        </div>
        {source && <div className="draft-viewer-shell">
            <Suspense fallback={<Skeleton variant="detail" label={arabic ? 'جارٍ تحميل الصورة…' : 'Loading image…'} />}>
                <Viewer kind={selected} name={names[selected]} source={source} language={language} reservationId={reference}
                    medicines={[]} live onClose={() => setSelected(null)} />
            </Suspense>
        </div>}
    </>;
}
