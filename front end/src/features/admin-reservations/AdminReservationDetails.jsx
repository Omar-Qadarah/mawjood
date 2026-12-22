import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import ReservationPaymentBadge from '../reservations/ReservationPaymentBadge.jsx';
import { useEffect, useRef } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { nameFor, regionLabel } from '../pharmacies/pharmacyData.js';
import { reservationDate, reservationStatusText } from './reservationDisplay.js';

export default function AdminReservationDetails({ id, row, result, language, expanded, onClose, onExpand, onRetry, onCustomer }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const heading = useRef(null);
    const booking = result.data?.data;
    const record = booking ?? row;
    const number = new Intl.NumberFormat(t('ar-JO', 'en'));
    const history = (booking?.status_history ?? []).filter(event => event.at);
    if (booking?.status_changed_at && history.at(-1)?.state !== booking.status) {
        history.push({ state: booking.status, at: booking.status_changed_at });
    }
    const money = (amount, currency) => amount == null || !/^[A-Z]{3}$/.test(currency ?? '') ? '—'
        : new Intl.NumberFormat(t('ar-JO', 'en-JO'), { style: 'currency', currency }).format(amount);

    useEffect(() => heading.current?.focus({ preventScroll: true }), []);

    return <aside className="admin-panel admin-review-details admin-reservation-details" aria-labelledby="admin-reservation-title">
        <header className="admin-review-detail-heading">
            <div>
                <h2 id="admin-reservation-title" ref={heading} tabIndex={-1}>{t('حجز', 'Reservation')} <bdi>#{id}</bdi></h2>
                {record && <span className="admin-review-badge" data-status={record.status}>{reservationStatusText(record.status, language)}</span>}
                {record?.pharmacy?.governorate && <span>{regionLabel(record.pharmacy.governorate, language)}</span>}
            </div>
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
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل الحجز…', 'Loading reservation details…')} />}
            {result.error && <div className="admin-reservation-error">
                {result.error.status === 404 ? <p role="alert">{t('الحجز غير متاح.', 'This reservation is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل تفاصيل الحجز.', 'Could not load reservation details.')}</Toast>}
                {result.error.status !== 404 && <button className="admin-outline" type="button" onClick={onRetry}>{t('إعادة المحاولة', 'Try again')}</button>}
            </div>}
            {booking && <>
                <dl className="admin-review-context">
                    <div><dt>{t('العميل', 'Customer')}</dt><dd>{booking.customer?.anonymized ? t('عميل مجهول الهوية', 'Anonymized customer')
                        : booking.customer?.id ? <button type="button" className="admin-review-link" onClick={() => onCustomer(booking.customer.id)}>
                            <bdi>{booking.customer.name}</bdi></button> : <bdi>{booking.customer?.name || '—'}</bdi>}</dd></div>
                    <div><dt>{t('الصيدلية', 'Pharmacy')}</dt><dd><bdi>{nameFor(booking.pharmacy, language) || '—'}</bdi></dd></div>
                    <div><dt>{t('المحافظة', 'Governorate')}</dt><dd>{regionLabel(booking.pharmacy?.governorate, language)}</dd></div>
                    <div><dt>{t('تاريخ الحجز', 'Reservation date')}</dt><dd><bdi>{reservationDate(booking.created_at, language, true)}</bdi></dd></div>
                    {booking.code && <div><dt>{t('رمز الحجز', 'Reservation code')}</dt><dd><bdi>{booking.code}</bdi></dd></div>}
                    {booking.payment_status && <div><dt>{t('الدفع', 'Payment')}</dt><dd>
                        <ReservationPaymentBadge status={booking.payment_status} refund={booking.refund_status} cents={booking.card_amount_cents} language={language} />
                    </dd></div>}
                    {booking.payment_method && <div><dt>{t('طريقة الدفع', 'Payment method')}</dt><dd>{booking.payment_method === 'card'
                        ? t('بالبطاقة', 'Card') : t('نقدًا عند الاستلام', 'Cash at pickup')}</dd></div>}
                    {booking.status === 'pending' && booking.response_deadline && <div><dt>{t('مهلة الرد', 'Response deadline')}</dt>
                        <dd><bdi>{reservationDate(booking.response_deadline, language, true)}</bdi></dd></div>}
                    {booking.status === 'confirmed' && booking.pickup_deadline && <div><dt>{t('مهلة الاستلام', 'Pickup deadline')}</dt>
                        <dd><bdi>{reservationDate(booking.pickup_deadline, language, true)}</bdi></dd></div>}
                </dl>
                <section><h3>{t('الأدوية المحجوزة', 'Reserved medicines')}</h3>
                    {booking.items?.length ? <ul className="admin-reservation-lines">
                        {booking.items.map(item => <li key={item.id}>
                            <span><strong><bdi>{(language === 'ar' && item.name_ar) || item.medicine_name_snapshot || item.name_ar || '—'}</bdi></strong>
                                {item.strength_text && <small><bdi>{item.strength_text}</bdi></small>}</span>
                            <span>{t('الكمية', 'Quantity')} <bdi>{number.format(item.quantity)}</bdi></span>
                        </li>)}
                    </ul> : <p className="admin-reservation-note">{t('لا توجد أدوية مسجّلة لهذا الحجز.', 'No items are recorded for this reservation.')}</p>}
                    {booking.pricing && <div className="admin-reservation-total">
                        <span>{t('إجمالي الحجز', 'Reservation total')}</span><strong><bdi>{money(booking.pricing.total, booking.pricing.currency)}</bdi></strong>
                    </div>}
                </section>
                {booking.pickup_documents_required && <section>
                    <h3>{t('المستندات', 'Documents')}</h3>
                    <p className="admin-reservation-note">{t('يتطلّب الاستلام التحقق من الوصفة وهوية المستلِم.', 'Pickup requires verifying the prescription and recipient ID.')}</p>
                </section>}
                <section><h3>{t('سجل تغيّر الحالة', 'Status history')}</h3>
                    {history.length ? <ol className="admin-reservation-lines">{history.map((event, index) => <li key={event.at + '-' + index}>
                        <span className="admin-review-badge" data-status={event.state}>{reservationStatusText(event.state, language)}</span>
                        <time dateTime={event.at}><bdi>{reservationDate(event.at, language, true)}</bdi></time>
                    </li>)}</ol> : <p className="admin-reservation-note">{t('لا توجد تغيّرات حالة مسجّلة.', 'No status changes are recorded.')}</p>}
                </section>
            </>}
        </div>
    </aside>;
}

