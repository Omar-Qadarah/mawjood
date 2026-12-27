import Toast from '../components/Toast.jsx';
import { useState } from 'react';
import { getPickupCode } from '../services/reservations';
import { arabic, customerReservationStatuses, reservationDateTime, reservationPrice } from './reservationLocale';
import PickupCheckout from './PickupCheckout';
import './reservationPayment.css';

const t = (ar, en) => arabic ? ar : en;

function Progress({ booking, status }) {
    const steps = [[t('أُرسل الطلب', 'Requested'), booking.created_at]];
    if (booking.confirmed_at || status === 'confirmed' || status === 'completed') {
        steps.push([t('أكّدت الصيدلية', 'Confirmed'), booking.confirmed_at]);
    }
    if (booking.paid_at) steps.push([t('تم الدفع', 'Card paid'), booking.paid_at]);
    if (status === 'confirmed') {
        steps.push([booking.pickup_code_state === 'refund_blocked' ? t('الاستلام متوقف بسبب الاسترداد', 'Pickup blocked by refund')
            : booking.pickup_code_state === 'locked' ? t('رمز الاستلام مقفل', 'Pickup code locked')
            : booking.pickup_code_state === 'available' ? t('جاهز للاستلام', 'Ready for pickup')
            : t('بانتظار الدفع أو اختيار النقد', 'Payment choice pending'), null, 'current']);
        steps.push([t('الاستلام', 'Pickup'), null, 'future']);
    } else if (status === 'pending') {
        steps.push([t('بانتظار الصيدلية', 'Awaiting pharmacy'), null, 'current']);
        steps.push([t('الاستلام بعد التأكيد', 'Pickup after confirmation'), null, 'future']);
    } else {
        steps.push([customerReservationStatuses[status] ?? status,
            booking.status === status ? booking.status_changed_at : booking.pickup_deadline || booking.response_deadline,
            status === 'completed' ? 'done' : 'ended']);
    }
    if (booking.refund_started_at) steps.push([t('بدأ الاسترداد', 'Refund started'), booking.refund_started_at]);
    if (booking.payment_refund) steps.push([t('استُردّ المبلغ', 'Refunded'), booking.payment_refund.occurred_at]);
    return <details className="booking-tracker" open>
        <summary>{t('تتبّع الحجز', 'Track reservation')}</summary>
        <ol className="booking-progress" aria-label={t('مسار الحجز', 'Reservation progress')}>
            {steps.map(([label, date, state = 'done'], index) => <li key={index + state} style={{ '--progress-index': index }} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                <span aria-hidden="true">{state === 'done' ? '✓' : state === 'ended' ? '×' : ''}</span>
                <strong>{label}</strong>
                {date && <time dateTime={date}>{reservationDateTime.format(new Date(date))}</time>}
            </li>)}
        </ol>
    </details>;
}

function Refund({ reservation }) {
    const { refund_status: state, payment_refund: refund, refund_started_at: started } = reservation;
    if (!state && !refund) {
        if (reservation.status !== 'expired' || !reservation.paid_at) return null;
        return <div className="booking-refund" role="status">{t(
            'انتهت مهلة الاستلام. تم تسجيل الدفع ولم يبدأ الاسترداد بعد.',
            'Pickup expired. Payment was received and the refund has not started yet.'
        )}</div>;
    }
    const complete = Boolean(refund || state === 'succeeded');
    const review = !complete && state !== 'pending';
    const cents = refund?.amount_usd_cents ?? reservation.card_amount_cents;
    const date = refund?.occurred_at ?? (!complete && started);
    return <div className="booking-refund" data-review={review} role="status">
        <strong>{complete ? t('تم استرداد المبلغ', 'Refund confirmed')
            : review ? t('الاسترداد يحتاج متابعة', 'Refund needs review')
                : t('جارٍ معالجة الاسترداد', 'Refund processing')}</strong>
        {reservation.status === 'expired' && <p>{t('انتهت مهلة الاستلام.', 'The pickup deadline passed.')}</p>}
        {review && <p>{state === 'partial'
            ? t('رُصد استرداد جزئي. راجع الدعم لتأكيد المبلغ.', 'Partial refund detected. Contact support to verify the amount.')
            : t('لم يكتمل الاسترداد. تواصل مع الدعم برقم الحجز.', 'Refund not completed. Contact support with your reference.')}</p>}
        {cents != null && !review && <bdi>USD {(cents / 100).toFixed(2)}</bdi>}
        {date && <time dateTime={date}>{reservationDateTime.format(new Date(date))}</time>}
    </div>;
}

export default function ReservationPayment({ reservation, status, onUpdated, checkoutOutcome, checkoutError }) {
    const [cashBusy, setCashBusy] = useState(false);
    const [cashError, setCashError] = useState(false);
    const [cardBusy, setCardBusy] = useState(false);
    const { stripe_sandbox: card, pickup_code_state: method, payment_status: payment, id } = reservation;
    const pricing = reservation.receipt ?? reservation.pricing;
    const confirmed = status === 'confirmed';
    const paid = Boolean(card?.paid || reservation.paid_at || payment === 'card_paid');
    const description = reservation.payment_refund || payment === 'card_refunded' ? t('مستردّ عبر Stripe', 'Refunded via Stripe')
        : payment === 'card_partially_refunded' ? t('استرداد جزئي قيد المراجعة', 'Partial refund under review')
        : method === 'refund_blocked' ? t('الاسترداد قيد المعالجة', 'Refund in progress')
        : payment === 'cash_paid' ? t('مدفوع نقدًا', 'Paid in cash')
        : paid ? t('مدفوع بالبطاقة التجريبية', 'Paid by test card')
        : status === 'pending' ? t('خيارات الدفع تظهر بعد تأكيد الصيدلية', 'Payment options appear after confirmation')
        : !confirmed ? t('لم يتم الدفع', 'Not paid')
        : method === 'choose' ? t('اختر طريقة الدفع', 'Choose how to pay')
        : method === 'awaiting_payment' ? t('بانتظار إتمام الدفع بالبطاقة', 'Awaiting card payment')
        : t('نقدًا عند الاستلام', 'Cash at pickup');

    async function chooseCash() {
        if (cashBusy || cardBusy) return;
        setCashBusy(true);
        setCashError(false);
        try {
            await getPickupCode(id, undefined, true);
            onUpdated();
        } catch {
            setCashError(true);
            setCashBusy(false);
        }
    }

    return <section className="booking-finance">
        <Progress booking={reservation} status={status} />
        <div className="booking-pay">
            <div className="booking-pay-title"><h2>{t('الدفع', 'Payment')}</h2>
                <strong><bdi>{reservationPrice(pricing?.currency, pricing?.total)}</bdi></strong></div>
            <p role="status">{description}</p>
            <Refund reservation={reservation} />
            {confirmed && !paid && method === 'choose' &&
                <button type="button" className="customer-booking-button booking-cash" disabled={cashBusy || cardBusy} onClick={chooseCash}>
                    <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <rect x="2" y="5" width="20" height="14" rx="2" />
                        <circle cx="12" cy="12" r="3" />
                        <path d="M5 12h1.5m11 0H19" />
                    </svg>
                    {cashBusy ? t('جارٍ التأكيد…', 'Confirming…') : t('اختيار الدفع نقدًا عند الاستلام', 'Choose cash at pickup')}
                </button>}
            {cashError && <Toast error>{t('تعذّر اختيار الدفع نقدًا.', 'Could not choose cash at pickup.')}</Toast>}
            {confirmed && !paid && !card?.can_start && method !== 'awaiting_payment' &&
                <small>{t('الدفع بالبطاقة غير متاح لهذا الحجز.', 'Card payment is unavailable for this reservation.')}</small>}
            {confirmed && <PickupCheckout reservation={reservation} details onUpdated={onUpdated}
                disabled={cashBusy} onBusy={setCardBusy}
                checkoutReturn={checkoutOutcome ? { id: String(id), outcome: checkoutOutcome, error: checkoutError } : undefined} />}
            {confirmed && !paid && card?.can_start && <small>{t('بطاقة Stripe تجريبية، لن يُخصم مبلغ حقيقي.', 'Stripe test mode. No real charge.')}</small>}
        </div>
    </section>;
}
