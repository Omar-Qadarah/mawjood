import { arabic, displayPrice } from './reservationLocale';

export default function PickupPayment({ payment, paymentStatus }) {
    if (!payment) return null;

    return <p className="pickup-payment">
        <strong>{payment.method === 'stripe_test'
            ? <>{arabic ? 'مدفوع عبر Stripe (محاكاة)' : 'Paid via Stripe (simulation)'} · <bdi>USD {payment.stripe_amount_usd}</bdi></>
            : paymentStatus === 'cash_paid' ? (arabic ? 'مدفوع نقدًا عند الاستلام' : 'Paid in cash at pickup')
            : (arabic ? 'الدفع عند الاستلام' : 'Pay at pickup')}</strong>
        <span>{payment.reservation_total === null
            ? (arabic ? 'السعر غير متاح' : 'Pricing unavailable')
            : <>{arabic ? 'إجمالي الحجز' : 'Reservation total'} · <bdi>{payment.reservation_currency} {displayPrice(payment.reservation_total)}</bdi></>}</span>
    </p>;
}
