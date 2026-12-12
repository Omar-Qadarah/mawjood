import { arabic, displayPrice } from './reservationLocale';

export default function PickupPayment({ payment }) {
    if (!payment) return null;

    return <p className="pickup-payment">
        <strong>{payment.method === 'stripe_test'
            ? <>{arabic ? 'تم الدفع عبر Stripe في الوضع التجريبي' : 'Paid in Stripe test mode'} · <bdi>USD {payment.stripe_amount_usd}</bdi></>
            : (arabic ? 'الدفع عند الاستلام' : 'Pay at pickup')}</strong>
        <span>{payment.reservation_total === null
            ? (arabic ? 'السعر غير متاح' : 'Pricing unavailable')
            : <>{arabic ? 'إجمالي الحجز' : 'Reservation total'} · <bdi>{payment.reservation_currency} {displayPrice(payment.reservation_total)}</bdi></>}</span>
    </p>;
}
