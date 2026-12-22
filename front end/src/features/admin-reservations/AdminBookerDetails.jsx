import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import { nameFor } from '../pharmacies/pharmacyData.js';
import { reservationDate, reservationStatusText } from './reservationDisplay.js';

export default function AdminBookerDetails({ id, row, scope, language, expanded, onClose, onExpand, onReservation }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const heading = useRef(null);
    const [page, setPage] = useState(1);
    const [revision, retry] = useState(0);
    const query = useMemo(() => ({ ...scope, customer_id: id, page, per_page: 10 }), [scope, id, page]);
    const result = useAdminResource('/admin/reservations', query, revision);
    const pages = result.data?.meta?.last_page ?? page;
    const number = new Intl.NumberFormat(t('ar-JO', 'en'));
    useEffect(() => heading.current?.focus({ preventScroll: true }), []);

    return <aside className="admin-panel admin-review-details admin-reservation-details" aria-labelledby="admin-booker-title">
        <header className="admin-review-detail-heading">
            <div><h2 id="admin-booker-title" ref={heading} tabIndex={-1}><bdi>{row?.anonymized
                ? t('عميل مجهول الهوية', 'Anonymized customer') : row?.name || t('العميل', 'Customer') + ' #' + id}</bdi></h2></div>
            <div className="admin-review-detail-controls">
                <button type="button" className="admin-outline admin-icon-button admin-reservation-expand" onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button type="button" className="admin-outline admin-icon-button" onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}>
                    <AdminIcon name="close" />
                </button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            <section><h3>{t('الحجوزات ضمن النطاق المحدّد', 'Reservations within the selected scope')}</h3>
                {result.loading && <Skeleton variant="table" label={t('جارٍ تحميل الحجوزات…', 'Loading reservations…')} />}
                {result.error && <div className="admin-reservation-error">
                    <Toast error>{t('تعذّر تحميل الحجوزات.', 'Could not load reservations.')}</Toast>
                    <button type="button" className="admin-outline" onClick={() => retry(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
                </div>}
                {result.data?.data.length ? <ul className="admin-reservation-lines admin-booker-lines">
                    {result.data.data.map(booking => <li key={booking.id}>
                        <button type="button" onClick={() => onReservation(booking.id)}>
                            <span><strong><bdi>#{booking.id}</bdi></strong><small><bdi>{nameFor(booking.pharmacy, language)}</bdi></small></span>
                            <time dateTime={booking.created_at}><bdi>{reservationDate(booking.created_at, language, true)}</bdi></time>
                            <span className="admin-review-badge" data-status={booking.status}>{reservationStatusText(booking.status, language)}</span>
                        </button>
                    </li>)}
                </ul> : result.data && <p className="admin-reservation-note">{t('لا توجد حجوزات مطابقة.', 'No reservations match.')}</p>}
                {(pages > 1 || page > 1) && <nav className="admin-booker-pages" aria-label={t('صفحات حجوزات العميل', 'Customer reservation pages')}>
                    <button type="button" className="admin-outline" disabled={page === 1} onClick={() => setPage(value => value - 1)}>{t('السابق', 'Previous')}</button>
                    <bdi aria-live="polite">{number.format(page)} / {number.format(pages)}</bdi>
                    <button type="button" className="admin-outline" disabled={page >= pages} onClick={() => setPage(value => value + 1)}>{t('التالي', 'Next')}</button>
                </nav>}
            </section>
        </div>
    </aside>;
}

