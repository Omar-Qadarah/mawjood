import { useEffect, useState } from 'react';
import { Notice } from '../admin/ui';
import { listCustomerReservations } from '../services/reservations';
import CancelPickup from './CancelPickup';
import ContactPharmacyLink from './ContactPharmacyLink';
import ReceiptLinks from './ReceiptLinks';
import PickupPayment from './PickupPayment';
import PickupCheckout, { clearHistoryCheckout } from './PickupCheckout';
import { refreshCheckout } from '../services/checkout';
import LinkedPrescriptionReservations from './LinkedPrescriptionReservations';

const language = document.documentElement.lang === 'ar' ? 'ar' : 'en';
const copy = language === 'ar' ? {
    title: 'حجوزاتي', intro: 'تابع حالة الاستلام وراجع حجوزاتك السابقة.',
    newReservation: 'حجز جديد', filter: 'حالة الحجز', active: 'الحجوزات النشطة', past: 'الحجوزات السابقة',
    loading: 'جارٍ تحميل الحجوزات…', emptyActive: 'لا توجد حجوزات نشطة', emptyPast: 'لا توجد حجوزات سابقة',
    activeHint: 'عند حجز دواء للاستلام، يمكنك متابعة حالة الحجز هنا.',
    pastHint: 'ستظهر هنا الحجوزات المكتملة أو المغلقة.',
    details: 'عرض الحجز', pages: 'صفحات الحجوزات', previous: 'السابق', next: 'التالي',
    page: (current, total) => `صفحة ${current} من ${total}`,
    cancelled: code => `تم إلغاء الحجز ${code}.`,
    statuses: { pending: 'بانتظار التأكيد', confirmed: 'مؤكد', completed: 'مكتمل', rejected: 'مرفوض', cancelled: 'ملغى', expired: 'منتهي' },
} : {
    title: 'My reservations', intro: 'Track pickup status and look up past reservations.',
    newReservation: 'New reservation', filter: 'Reservation status', active: 'Active reservations', past: 'Past reservations',
    loading: 'Loading reservations…', emptyActive: 'No active reservations', emptyPast: 'No past reservations',
    activeHint: 'When you reserve medicine for pickup, you can track it here.',
    pastHint: 'Completed and closed reservations will appear here.',
    details: 'View reservation', pages: 'Reservation pages', previous: 'Previous', next: 'Next',
    page: (current, total) => `Page ${current} of ${total}`,
    cancelled: code => `Reservation ${code} was cancelled.`,
    statuses: { pending: 'Awaiting confirmation', confirmed: 'Confirmed', completed: 'Completed', rejected: 'Declined', cancelled: 'Cancelled', expired: 'Expired' },
};
const dateFormat = new Intl.DateTimeFormat(language === 'ar' ? 'ar-JO' : 'en', { dateStyle: 'medium' });

export default function MyReservations() {
    const [status, setStatus] = useState('active');
    const [checkoutReturn] = useState(() => {
        const query = new URLSearchParams(window.location.search);
        const id = query.get('reservation');
        const outcome = query.get('checkout');
        if (!/^\d+$/.test(id ?? '') || !['returned', 'cancelled'].includes(outcome)) return null;

        return { id, outcome, page: Math.max(1, Number(query.get('page')) || 1) };
    });
    const [page, setPage] = useState(checkoutReturn?.page ?? 1);
    const [checkingPayment, setCheckingPayment] = useState(checkoutReturn?.outcome === 'returned');
    const [checkoutError, setCheckoutError] = useState('');
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(true);
    const [revision, setRevision] = useState(0);
    const [confirmation, setConfirmation] = useState('');

    useEffect(() => {
        if (!checkoutReturn) return;

        const request = new AbortController();
        clearHistoryCheckout(checkoutReturn.id);
        if (checkoutReturn.outcome === 'returned') {
            refreshCheckout(checkoutReturn.id, request.signal)
                .then(({ data }) => {
                    if (!data?.paid) setCheckoutError('Stripe has not confirmed the test payment yet.');
                })
                .catch(() => {
                    if (!request.signal.aborted) setCheckoutError('Could not check the Stripe test payment. Reload to try again.');
                })
                .finally(() => {
                    if (!request.signal.aborted) setCheckingPayment(false);
                });
        }
        return () => request.abort();
    }, [checkoutReturn]);

    useEffect(() => {
        if (checkingPayment) return;
        const request = new AbortController();
        setBusy(true);
        setError('');
        listCustomerReservations({ status, page }, request.signal)
            .then(data => {
                if (data.last_page < page) {
                    setPage(data.last_page);
                } else {
                    setResult(data);
                }
            })
            .catch(exception => {
                if (!request.signal.aborted) {
                    setResult(null);
                    setError(exception.message);
                }
            })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [status, page, revision, checkingPayment]);

    useEffect(() => {
        if (result && checkoutReturn) {
            document.getElementById('pickup-' + checkoutReturn.id)?.scrollIntoView({ block: 'nearest' });
        }
    }, [result, checkoutReturn]);

    const checkoutProps = {
        page,
        onUpdated: () => setRevision(current => current + 1),
        checkoutReturn: checkoutReturn && { ...checkoutReturn, error: checkoutError },
    };

    function handleCancelled(reservation) {
        setResult(null);
        setConfirmation(copy.cancelled(reservation.code));
        setRevision(current => current + 1);
    }

    function changeStatus(next) {
        if (next === status) return;
        setBusy(true);
        setResult(null);
        setStatus(next);
        setPage(1);
    }

    return <>
        <header className="reservation-booking-header reservation-history-header">
            <div>
                <h1>{copy.title}</h1>
                <p>{copy.intro}</p>
            </div>
            <a className="button secondary" href={'/reserve?lang=' + language}>{copy.newReservation}</a>
        </header>
        <section className="reservation-history-content" aria-label={copy.title} aria-busy={busy}>
            <div className="reservation-history-filters" role="group" aria-label={copy.filter}>
                {['active', 'past'].map(value => <button key={value} className="button secondary" type="button"
                    aria-pressed={status === value} onClick={() => changeStatus(value)}>{copy[value]}</button>)}
            </div>
            <Notice error>{error}</Notice>
            <Notice>{confirmation}</Notice>
            {busy && <p role="status">{copy.loading}</p>}
            {!busy && result?.data.length === 0 && <div className="panel reservation-booking-card reservation-history-empty" role="status">
                <h2>{status === 'active' ? copy.emptyActive : copy.emptyPast}</h2>
                <p>{status === 'active' ? copy.activeHint : copy.pastHint}</p>
            </div>}
            {result?.data.length > 0 && <ul className="reservation-history-list">{result.data.map(reservation => reservation.linked_reservations
                ? <li className="panel reservation-history-card" key={reservation.id}>
                <LinkedPrescriptionReservations reservations={reservation.linked_reservations} reasons={result.cancellation_reasons} onCancelled={handleCancelled}
                    checkoutProps={checkoutProps} remaining={{ items: reservation.remaining_items, resumeFromId: reservation.resume_from_id }} />
            </li> : <li className="panel reservation-history-card" key={reservation.id} id={'pickup-' + reservation.id}>
                <div className="reservation-history-card-header">
                    <div>
                        <h2 dir="auto">{reservation.pharmacy}</h2>
                        <small className="table-secondary"><bdi>{reservation.code}</bdi> · <time dateTime={reservation.created_at}>
                            {dateFormat.format(new Date(reservation.created_at))}
                        </time></small>
                    </div>
                    <span className={'status status-' + reservation.status}>{copy.statuses[reservation.status] ?? reservation.status}</span>
                </div>
                <div>
                    {reservation.decline_message && <small className="table-secondary">{reservation.decline_message}</small>}
                    <PickupPayment payment={reservation.payment} />
                    <PickupCheckout reservation={reservation} {...checkoutProps} />
                </div>
                <div className="customer-reservation-links">
                    <a className="button secondary" href={'/reserve?reservation=' + reservation.id} aria-label={copy.details + ' ' + reservation.code}>{copy.details}</a>
                    <ContactPharmacyLink reservation={reservation} />
                    <ReceiptLinks reservation={reservation} />
                    <CancelPickup reservation={reservation} reasons={result.cancellation_reasons} onCancelled={handleCancelled} />
                    {reservation.can_resume_prescription
                        ? <a className="button primary" href={'/read-prescription?continue_from=' + reservation.id}>
                            {reservation.standalone_retry
                                ? (reservation.status === 'rejected' ? 'Search another pharmacy' : 'Search pharmacies again')
                                : 'Search remaining medicines'}
                        </a>
                        : reservation.standalone_retry && <a className="button primary" href="/reserve">Start a new medicine search</a>}
                </div>
            </li>)}</ul>}
            {result?.last_page > 1 && <nav className="customer-list-pagination" aria-label={copy.pages}>
                <button className="button secondary" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>{copy.previous}</button>
                <span>{copy.page(page, result.last_page)}</span>
                <button className="button secondary" disabled={busy || page >= result.last_page} onClick={() => setPage(page + 1)}>{copy.next}</button>
            </nav>}
        </section>
    </>;
}
