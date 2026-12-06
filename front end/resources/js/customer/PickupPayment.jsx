export default function PickupPayment({ payment }) {
    if (!payment) return null;

    return <p className="pickup-payment">
        <strong>{payment.method === 'stripe_test'
            ? `Paid in Stripe test mode · USD ${payment.stripe_amount_usd}`
            : 'Pay at pickup'}</strong>
        <span>{payment.reservation_total === null
            ? 'Pricing unavailable'
            : `Reservation total · ${payment.reservation_currency} ${payment.reservation_total}`}</span>
    </p>;
}
