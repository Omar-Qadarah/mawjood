import Toast from '../components/Toast.jsx';
import { useEffect, useState } from 'react';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';
import { getCustomerReservation, attachPickupDocuments } from '../services/reservations';
import { uploadPickupDocuments } from '../services/prescriptions';
import { refreshCheckout } from '../services/checkout';
import CancelPickup from './CancelPickup';
import ContactPharmacyLink from './ContactPharmacyLink';
import PickupCheckout, { clearHistoryCheckout, finishCheckoutReturn, paymentUpdateKey } from './PickupCheckout';
import PickupDocumentFields from './PickupDocumentFields';
import ReceiptLinks from './ReceiptLinks';
import ReservationPharmacyRating from './ReservationPharmacyRating';
import CustomerReservationPickup from './CustomerReservationPickup';
import CustomerReservationDocuments from './CustomerReservationDocuments';
import { arabic, customerReservationStatuses, declineMessage, language, medicineName, pharmacyName,
    reservationDateTime, reservationPrice } from './reservationLocale';

const t = (ar, en) => arabic ? ar : en;
const number = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO');
const title = t('تفاصيل الحجز', 'Reservation details');
export default function CustomerReservationDetails({ id, checkoutOutcome }) {
    const [notice, setNotice] = useState('');
    const [reservation, setReservation] = useState(null);
    const [revision, setRevision] = useState(0);
    const [clock, setClock] = useState(Date.now);
    const [loading, setLoading] = useState(true);
    const [failure, setFailure] = useState('');
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState(false);
    const [checkoutError, setCheckoutError] = useState('');
    const refresh = () => setRevision(current => current + 1);
    const paid = Boolean(reservation?.stripe_sandbox?.paid);

    useEffect(() => {
        const key = paymentUpdateKey(id);
        if (paid) {
            try { localStorage.setItem(key, String(Date.now())); } catch { /* Server refresh still works. */ }
            return;
        }
        function onPaymentUpdate(event) {
            if (event.key === key && event.newValue) setRevision(current => current + 1);
        }
        window.addEventListener('storage', onPaymentUpdate);
        return () => window.removeEventListener('storage', onPaymentUpdate);
    }, [id, paid]);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setFailure('');
        const reconcile = revision === 0 && ['returned', 'cancelled'].includes(checkoutOutcome)
            ? refreshCheckout(id, controller.signal).catch(() => {
                if (!controller.signal.aborted) setCheckoutError(t('تعذّر التحقق من الدفع بعد.', 'Unable to verify the payment yet.'));
            })
            : Promise.resolve();
        if (checkoutOutcome) clearHistoryCheckout(id);
        reconcile.then(() => getCustomerReservation(id, controller.signal)).then(({ data }) => {
            if (!controller.signal.aborted && checkoutOutcome) finishCheckoutReturn(id);
            if (!controller.signal.aborted) { setReservation(data); setClock(Date.now()); }
        }).catch(error => {
            if (controller.signal.aborted) return;
            if (error.status === 404 || error.status === 403) setReservation(null);
            setFailure(error.status === 404 || error.status === 403
                ? t('الحجز غير متاح.', 'This reservation is unavailable.')
                : t('تعذّر تحميل حالة الحجز.', 'Could not load the reservation status.'));
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [id, revision, checkoutOutcome]);

    const active = ['pending', 'confirmed'].includes(reservation?.status);
    const deadline = reservation?.status === 'confirmed' ? reservation?.pickup_deadline : reservation?.response_deadline;
    const deadlineTime = deadline ? Date.parse(deadline) : null;
    const expired = reservation?.status === 'expired' || (active && deadlineTime !== null && deadlineTime <= clock);
    const status = expired ? 'expired' : reservation?.status;
    const awaitingRefund = expired && reservation?.stripe_sandbox?.paid && !reservation.payment_refund;

    useEffect(() => {
        if ((!active || expired) && !awaitingRefund) return;
        const timer = setInterval(() => {
            if (document.visibilityState === 'visible') setRevision(current => current + 1);
        }, 20000);
        const deadlineTimer = expired || deadlineTime === null ? null : setTimeout(() => {
            setClock(Date.now());
            setRevision(current => current + 1);
        }, Math.min(2147483647, Math.max(0, deadlineTime - Date.now()) + 100));
        function onVisible() {
            if (document.visibilityState === 'visible') setRevision(current => current + 1);
        }
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(timer);
            clearTimeout(deadlineTimer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [active, awaitingRefund, deadlineTime, expired]);

    async function sendDocuments(event) {
        event.preventDefault();
        const files = new FormData(event.currentTarget);
        setUploading(true);
        setUploadError(false);
        try {
            const { data: documents } = await uploadPickupDocuments(files);
            const { data } = await attachPickupDocuments(id, documents.id);
            setReservation(data);
            setNotice('documents');
        } catch {
            setUploadError(true);
        } finally {
            setUploading(false);
        }
    }

    const place = reservation ? [
        pharmacyName(reservation),
        reservation.pharmacy_address,
        reservation.pharmacy_city && cityLabel(reservation.pharmacy_city, language),
    ].filter(Boolean) : [];
    const pricing = reservation?.receipt ?? reservation?.pricing;
    const retryPrescription = reservation?.prescription_remainder?.items?.length > 0;
    const documentUrls = reservation?.pickup_document_urls;
    const showAttachments = active && !expired && (reservation.pickup_documents_required || documentUrls);

    return <main className="customer-bookings customer-booking-details" aria-labelledby="booking-details-title">
        <header className="customer-bookings-heading">
            <div><h1 id="booking-details-title">{title}</h1>
                {place.length > 0 && <p>{[...new Set(place)].map(area => <bdi key={area}>{area}</bdi>)}</p>}
            </div>
            {status && <span className="customer-booking-status" data-status={status}>{customerReservationStatuses[status] ?? status}</span>}
        </header>
        {notice === 'cancelled' && <Toast onDismiss={() => setNotice('')}>{t('تم إلغاء الحجز.', 'Reservation cancelled.')}</Toast>}
        {notice === 'documents' && <Toast onDismiss={() => setNotice('')}>{t('تم حفظ المستندات.', 'Documents saved.')}</Toast>}
        {!reservation && loading && <p className="customer-bookings-empty" role="status">{t('جارٍ تحميل تفاصيل الحجز…', 'Loading reservation details…')}</p>}
        {failure && <div className="customer-bookings-empty"><Toast error>{failure}</Toast>
            <button type="button" className="customer-booking-button" onClick={refresh}>{t('إعادة المحاولة', 'Try again')}</button>
        </div>}
        {reservation && <>
            <CustomerReservationPickup key={reservation.id} {...{ reservation, expired }} onUpdated={refresh} />
            {reservation.decline_message && <section className="customer-booking-pickup">
                <div><h2>{t('سبب الرفض', 'Reason for rejection')}</h2><p>{declineMessage(reservation)}</p></div>
            </section>}
            <div className="customer-booking-detail-grid">
                <section aria-labelledby="booking-items-title">
                    <h2 id="booking-items-title">{t('الأدوية والعبوات', 'Medicines and packs')}</h2>
                    {reservation.items.map(item => {
                        const [name, ...pack] = medicineName(item).split(' · ');
                        return <div key={item.inventory_item_id} className="customer-booking-line">
                            <span><strong><bdi>{name}</bdi></strong><small>{pack.join(' · ')}</small></span>
                            <span>{t('الكمية', 'Quantity')} · {number.format(item.quantity)}</span>
                            <strong><bdi>{reservationPrice(pricing?.currency, item.unit_price, item.quantity)}</bdi></strong>
                        </div>;
                    })}
                </section>
                <dl>
                    <div><dt>{t('تاريخ الطلب', 'Requested on')}</dt><dd><time dateTime={reservation.created_at}>
                        {reservationDateTime.format(new Date(reservation.created_at))}
                    </time></dd></div>
                    <div className="customer-booking-payment"><div><dt>{t('طريقة الدفع', 'Payment method')}</dt><dd>{reservation.payment_status === 'cash_paid' ? t('مدفوع نقدًا عند الاستلام', 'Paid in cash at pickup')
                        : reservation.payment_refund || reservation.payment_status === 'card_refunded'
                        ? t('مستردّ عبر Stripe', 'Refunded via Stripe')
                        : reservation.stripe_sandbox?.paid || reservation.payment_status === 'card_paid'
                        ? t('مدفوع عبر Stripe (محاكاة)', 'Paid via Stripe (simulation)')
                        : reservation.pickup_code_state === 'awaiting_payment' ? t('بانتظار الدفع بالبطاقة', 'Awaiting card payment')
                        : reservation.pickup_code_state === 'choose' && status === 'confirmed' ? t('اختر طريقة الدفع', 'Choose how to pay')
                        : t('نقدًا عند الاستلام', 'Cash at pickup')}
                        {status === 'confirmed' && !reservation.stripe_sandbox?.can_start && !paid
                            && reservation.pickup_code_state !== 'awaiting_payment' && <small>
                            {t('الدفع بالبطاقة غير متاح لهذا الحجز.', 'Card payment is unavailable for this reservation.')}
                        </small>}</dd></div>
                        {status === 'confirmed' && <PickupCheckout reservation={reservation} page={1} details onUpdated={refresh}
                            checkoutReturn={checkoutOutcome ? { id: String(id), outcome: checkoutOutcome, error: checkoutError } : undefined} />}
                    </div>
                    {reservation.payment_refund && <div><dt>{t('الاسترداد', 'Refund')}</dt><dd>
                        {t('استُردّ المبلغ', 'Payment refunded')} · <bdi>{new Intl.NumberFormat(reservationDateTime.resolvedOptions().locale, {
                            style: 'currency', currency: 'USD', currencyDisplay: 'code',
                        }).format(reservation.payment_refund.amount_usd_cents / 100)}</bdi>
                        <small><time dateTime={reservation.payment_refund.occurred_at}>
                            {reservationDateTime.format(new Date(reservation.payment_refund.occurred_at))}
                        </time></small>
                    </dd></div>}
                    <div><dt>{t('الإجمالي', 'Total')}</dt><dd><bdi>{reservationPrice(pricing?.currency, pricing?.total)}</bdi>
                        {pricing?.service_fee != null && <small>{t('يشمل رسوم الخدمة', 'Includes service fee')} · <bdi>{reservationPrice(pricing.currency, pricing.service_fee)}</bdi></small>}
                    </dd></div>
                    <div><dt>{t('رقم الحجز', 'Reservation reference')}</dt><dd><bdi>{reservation.code}</bdi></dd></div>
                </dl>
            </div>
            {showAttachments && <section className="customer-booking-document-status">
                <h2>{t('مرفقات الحجز', 'Reservation documents')}</h2>
                {documentUrls && <CustomerReservationDocuments urls={documentUrls} reference={reservation.code} />}
                {reservation.pickup_documents_required && (reservation.pickup_documents_uploaded
                    ? <p>{t('أحضر الوصفة والهوية الأصليتين عند الاستلام.', 'Bring the original prescription and ID at pickup.')}</p>
                    : <form onSubmit={sendDocuments}>
                    <PickupDocumentFields busy={uploading} />
                    <button className="customer-booking-button" type="submit" disabled={uploading}>{t('حفظ المستندات', 'Save documents')}</button>
                    {uploadError && <Toast error>{t('تعذّر حفظ المستندات.', 'Could not save the documents.')}</Toast>}
                </form>)}
            </section>}
            {status === 'completed' && <ReservationPharmacyRating reservation={reservation} />}
            {retryPrescription && <section className="customer-booking-document-status">
                <h2>{t('الأدوية المتبقية', 'Medicines still needed')}</h2>
                <ul>{reservation.prescription_remainder.items.map(item =>
                    <li key={JSON.stringify([item.name, item.strength])}>{[item.name, item.strength].filter(Boolean).join(' · ')} × {number.format(item.quantity)}</li>)}</ul>
                <a className="customer-booking-button" href={'/read-prescription?continue_from=' + id + '&lang=' + language}>
                    {t('البحث عن الأدوية المتبقية', 'Search for remaining medicines')}
                </a>
            </section>}
            <div className="customer-booking-actions">
                {reservation.pharmacy_contact_url && <ContactPharmacyLink reservation={reservation} />}
                <ReceiptLinks reservation={reservation} />
                {!retryPrescription && ['cancelled', 'expired', 'rejected'].includes(status) &&
                    <a className="customer-booking-button" href={'/search?lang=' + language + '#medicine-query'}>
                        {t('ابدأ بحثًا جديدًا عن الأدوية', 'Start a new medicine search')}
                    </a>}
                {(!expired || reservation.customer_cancellation_reason) && <CancelPickup reservation={reservation}
                    reasons={reservation.cancellation_reasons} onCancelled={() => { setNotice('cancelled'); refresh(); }} />}
            </div>
        </>}
    </main>;
}
