import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import { bookingStatusText, customerStatus, customerStatusText, formatCustomerDate } from './customerDisplay.js';

export default function AdminCustomerDetails({ id, row, result, language, expanded, onClose, onExpand, onRetry, onEdit }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const heading = useRef(null);
    const [page, setPage] = useState(1);
    const [revision, retryPage] = useState(0);
    const query = useMemo(() => ({ reservation_page: page }), [page]);
    const pageResult = useAdminResource(page > 1 ? '/admin/customers/' + id : null, query, revision);
    const customer = result.data?.data;
    const identity = customer ?? row;
    const status = identity && customerStatus(identity);
    const bookingPage = result.data?.reservations;
    const reservations = page > 1 ? pageResult.data?.reservations : bookingPage;
    const pages = Math.max(1, bookingPage?.last_page ?? 1);
    const number = value => new Intl.NumberFormat(t('ar-JO', 'en')).format(value);

    useEffect(() => heading.current?.focus({ preventScroll: true }), []);

    return <aside className="admin-panel admin-review-details admin-customer-details" aria-labelledby="admin-customer-title">
        <header className="admin-review-detail-heading">
            <div>
                <h2 id="admin-customer-title" ref={heading} tabIndex={-1}><bdi>{status === 'anonymized'
                    ? t('عميل مجهول الهوية', 'Anonymized customer') : identity?.name ?? '#' + id}</bdi></h2>
                {status && <span className="admin-review-badge" data-status={status}>{customerStatusText(status, language)}</span>}
            </div>
            <div className="admin-review-detail-controls">
                <button type="button" className="admin-outline admin-icon-button admin-customer-expand" onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button type="button" className="admin-outline admin-icon-button" onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}>
                    <AdminIcon name="close" />
                </button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل العميل…', 'Loading customer details…')} />}
            {result.error && <div className="admin-customer-error">
                {result.error.status === 404 ? <p role="alert">{t('حساب العميل غير متاح.', 'This customer account is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل تفاصيل العميل.', 'Could not load customer details.')}</Toast>}
                {result.error.status !== 404 && <button type="button" className="admin-outline" onClick={onRetry}>{t('إعادة المحاولة', 'Try again')}</button>}
            </div>}
            {customer && <>
                <section>
                    <div className="admin-customer-details-actions">
                        <h3>{t('بيانات العميل', 'Customer details')}</h3>
                        {status !== 'anonymized' && <button type="button" className="admin-outline" aria-haspopup="dialog"
                            onClick={event => onEdit(event, customer)}>
                            <AdminIcon name="pencil" />{t('تعديل بيانات العميل', 'Edit customer details')}
                        </button>}
                    </div>
                    <dl className="admin-review-context">
                        <div><dt>{t('البريد الإلكتروني', 'Email')}</dt><dd><bdi>{displayEmail(customer.email)}</bdi></dd></div>
                        <div><dt>{t('تاريخ التسجيل', 'Date joined')}</dt><dd><bdi>{formatCustomerDate(customer.created_at, language)}</bdi></dd></div>
                        <div><dt>{t('الحالة', 'Status')}</dt><dd>{customerStatusText(status, language)}</dd></div>
                        <div><dt>{t('عدد الحجوزات', 'Reservation count')}</dt><dd>{number(bookingPage?.total ?? 0)}</dd></div>
                    </dl>
                </section>
                <section className="admin-customer-bookings" aria-busy={pageResult.loading || undefined}>
                    <h3>{t('الحجوزات', 'Reservations')}</h3>
                    {pageResult.loading && <Skeleton variant="detail" label={t('جارٍ تحميل الحجوزات…', 'Loading reservations…')} />}
                    {pageResult.error && <div className="admin-customer-error">
                        <Toast error>{t('تعذّر تحميل الحجوزات.', 'Could not load reservations.')}</Toast>
                        <button type="button" className="admin-outline" onClick={() => retryPage(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
                    </div>}
                    {reservations?.data.length ? <ul className="admin-customer-booking-list">
                        {reservations.data.map(booking => <li key={booking.id}>
                            <div><strong><bdi>#{booking.id}</bdi></strong>
                                <p><bdi>{booking.pharmacy?.['name_' + language] || booking.pharmacy?.name_en || booking.pharmacy?.name_ar || '—'}</bdi></p>
                            </div>
                            <time dateTime={booking.created_at}><bdi>{formatCustomerDate(booking.created_at, language, true)}</bdi></time>
                            <span className="admin-review-badge" data-status={booking.status}>{bookingStatusText(booking.status, language)}</span>
                        </li>)}
                    </ul> : reservations && <p className="admin-customer-note">{t('لا توجد حجوزات لهذا الحساب.', 'This account has no reservations.')}</p>}
                    {pages > 1 && <nav className="admin-customer-booking-pages" aria-label={t('صفحات حجوزات العميل', 'Customer reservation pages')}>
                        <button type="button" className="admin-outline" disabled={page === 1} onClick={() => setPage(value => value - 1)}>{t('السابق', 'Previous')}</button>
                        <bdi aria-live="polite">{number(page)} / {number(pages)}</bdi>
                        <button type="button" className="admin-outline" disabled={page >= pages} onClick={() => setPage(value => value + 1)}>{t('التالي', 'Next')}</button>
                    </nav>}
                </section>
            </>}
        </div>
    </aside>;
}

