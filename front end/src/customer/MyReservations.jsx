import { useLocation, useNavigationType } from 'react-router';
import Toast from '../components/Toast.jsx';
import { lazy, Suspense, useEffect, useState } from 'react';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';
import { refreshCheckout } from '../services/checkout';
import { listCustomerReservations } from '../services/reservations';
import LinkedPrescriptionReservations from './LinkedPrescriptionReservations';
import PickupCheckout, { clearHistoryCheckout } from './PickupCheckout';
import { readReservationDrafts, reviewDraftUrl } from './reservationDraft';
import { arabic, customerReservationStatuses, language, medicineName, pharmacyName,
    reservationDateTime, reservationDetailsUrl, reservationPrice } from './reservationLocale';
import './customer-reservations.css';

const Details = lazy(() => import('./CustomerReservationDetails.jsx'));
const t = (ar, en) => arabic ? ar : en;
const number = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO');
const title = t('حجوزاتي', 'My reservations');
const loading = t('جارٍ تحميل الحجوزات…', 'Loading reservations…');
const searchUrl = '/search?lang=' + language + '#medicine-query';

function ReservationList({ checkoutReturn }) {
    const [drafts, setDrafts] = useState(() => Object.entries(readReservationDrafts()));
    const [page, setPage] = useState(checkoutReturn?.page ?? 1);
    const [checkingPayment, setCheckingPayment] = useState(checkoutReturn?.outcome === 'returned');
    const [checkoutError, setCheckoutError] = useState('');
    const [result, setResult] = useState(null);
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(true);
    const [revision, setRevision] = useState(0);
    const location = useLocation();
    const navigationType = useNavigationType();
    const [confirmation, setConfirmation] = useState(() => navigationType !== 'POP' && location.state?.reservationSent ? t('تم إرسال طلب الحجز.', 'Reservation request sent.') : '');

    useEffect(() => {
        function refresh(event) {
            if (!event.persisted) return;
            setDrafts(Object.entries(readReservationDrafts()));
            setRevision(value => value + 1);
        }
        addEventListener('pageshow', refresh);
        return () => removeEventListener('pageshow', refresh);
    }, []);

    useEffect(() => {
        if (!checkoutReturn) return;
        clearHistoryCheckout(checkoutReturn.id);
        if (checkoutReturn.outcome !== 'returned') return;
        const controller = new AbortController();
        refreshCheckout(checkoutReturn.id, controller.signal)
            .then(({ data }) => {
                if (!data?.paid) setCheckoutError(t('لم يؤكد Stripe الدفعة بعد.', 'Stripe has not confirmed the payment yet.'));
            })
            .catch(() => {
                if (!controller.signal.aborted) setCheckoutError(t('تعذّر التحقق من الدفع.', 'Could not check the payment.'));
            })
            .finally(() => { if (!controller.signal.aborted) setCheckingPayment(false); });
        return () => controller.abort();
    }, [checkoutReturn]);

    useEffect(() => {
        if (checkingPayment) return;
        const controller = new AbortController();
        setBusy(true);
        setError(false);
        listCustomerReservations({ status: 'all', page }, controller.signal)
            .then(data => {
                if (controller.signal.aborted) return;
                if (page > data.last_page) setPage(data.last_page);
                else setResult(data);
            })
            .catch(() => {
                if (!controller.signal.aborted) { setResult(null); setError(true); }
            })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [page, revision, checkingPayment]);

    useEffect(() => {
        if (result && checkoutReturn) document.getElementById('pickup-' + checkoutReturn.id)?.scrollIntoView({ block: 'nearest' });
    }, [result, checkoutReturn]);

    const refresh = () => setRevision(current => current + 1);
    const checkoutProps = { page, onUpdated: refresh, checkoutReturn: checkoutReturn && { ...checkoutReturn, error: checkoutError } };

    return <main className="customer-bookings" aria-labelledby="my-bookings-title">
        <header className="customer-bookings-heading">
            <h1 id="my-bookings-title">{title}</h1>
            <a className="customer-booking-button" href={searchUrl}>{t('البحث عن دواء', 'Find medicine')}</a>
        </header>
        {confirmation && <Toast>{confirmation}</Toast>}
        <section className="customer-bookings-list" aria-label={title} aria-busy={busy}>
            {busy ? <p className="customer-bookings-empty" role="status">{loading}</p>
                : error ? <div className="customer-bookings-empty">
                    <Toast error>{t('تعذّر تحميل الحجوزات.', 'Could not load reservations.')}</Toast>
                    <button className="customer-booking-button" type="button" onClick={refresh}>{t('إعادة المحاولة', 'Try again')}</button>
                </div> : !result?.data.length ? <p className="customer-bookings-empty">{t('لا توجد حجوزات بعد', 'No reservations yet')}</p>
                : result.data.map(reservation => {
                    if (reservation.linked_reservations) return <div className="customer-bookings-empty" key={reservation.id}>
                        <LinkedPrescriptionReservations reservations={reservation.linked_reservations} reasons={result.cancellation_reasons}
                            onCancelled={entry => {
                                setConfirmation(t('تم إلغاء الحجز ', 'Cancelled reservation ') + entry.code);
                                refresh();
                            }} checkoutProps={checkoutProps}
                            remaining={{ items: reservation.remaining_items, resumeFromId: reservation.resume_from_id }} />
                    </div>;

                    const names = [...new Set(reservation.items.map(item => medicineName(item).split(' · ')[0]))];
                    const quantity = reservation.items.reduce((total, item) => total + Number(item.quantity), 0);
                    return <div key={reservation.id} id={'pickup-' + reservation.id}>
                        <a className="customer-booking-card" href={reservationDetailsUrl(reservation.id)}>
                            <span><strong><bdi>{pharmacyName(reservation)}</bdi></strong>
                                <small><time dateTime={reservation.created_at}>{reservationDateTime.format(new Date(reservation.created_at))}</time></small>
                            </span>
                            <span className="customer-booking-status" data-status={reservation.status}>
                                {customerReservationStatuses[reservation.status] ?? reservation.status}
                                {reservation.status === 'completed' && ['cash_paid', 'card_paid'].includes(reservation.payment_status)
                                    && t(' · مدفوع', ' · Paid')}
                            </span>
                            <span className="customer-booking-medicines">{names.map(name => <bdi key={name}>{name}</bdi>)}</span>
                            <strong className="customer-booking-amount"><bdi>{reservationPrice(reservation.pricing?.currency, reservation.pricing?.total)}</bdi>
                                <small>{t('الكمية', 'Quantity')} · {number.format(quantity)}</small>
                            </strong>
                        </a>
                        {checkoutReturn?.id === String(reservation.id) && <PickupCheckout reservation={reservation} {...checkoutProps} />}
                    </div>;
                })}
        </section>
        {result?.last_page > 1 && <nav className="customer-booking-actions" aria-label={t('صفحات الحجوزات', 'Reservation pages')}>
            <button className="customer-booking-button" type="button" disabled={busy || page === 1}
                onClick={() => setPage(page - 1)}>{t('السابق', 'Previous')}</button>
            <span>{number.format(page)} / {number.format(result.last_page)}</span>
            <button className="customer-booking-button" type="button" disabled={busy || page >= result.last_page}
                onClick={() => setPage(page + 1)}>{t('التالي', 'Next')}</button>
        </nav>}
        {drafts.length > 0 && <section className="customer-booking-drafts" aria-labelledby="reservation-drafts">
            <h2 id="reservation-drafts">{t('مسوّدات الحجز', 'Reservation drafts')}</h2>
            <div className="customer-bookings-list">{drafts.map(([pharmacy, draft]) =>
                <a key={pharmacy} className="customer-booking-card" href={reviewDraftUrl(pharmacy, draft, language)}>
                    <span><strong><bdi>{draft.name}</bdi></strong><small>{draft.items.map(item => item.name).filter(Boolean).join(' · ')}</small></span>
                    <span className="customer-booking-status">{t('مسوّدة · لم تُرسل', 'Draft · Not sent')}</span>
                </a>)}</div>
        </section>}
    </main>;
}

export default function MyReservations() {
    const [route] = useState(() => {
        const query = new URLSearchParams(location.search);
        const id = query.get('reservation');
        if (!/^[1-9]\d{0,18}$/.test(id ?? '')) return {};
        const outcome = query.get('checkout');
        if (query.get('page') === 'details') return { id, outcome };
        return ['returned', 'cancelled'].includes(outcome)
            ? { checkout: { id, outcome, page: Math.max(1, parseInt(query.get('page'), 10) || 1) } }
            : { id };
    });

    return <>
        {route.id ? <Suspense fallback={<main className="customer-bookings"><p role="status">{loading}</p></main>}>
            <Details id={route.id} checkoutOutcome={route.outcome} />
        </Suspense> : <ReservationList checkoutReturn={route.checkout} />}
        <CustomerHomeFooter language={language} searchTarget={searchUrl} />
    </>;
}
