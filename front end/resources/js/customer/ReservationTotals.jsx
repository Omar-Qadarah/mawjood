import { arabic, displayPrice, draftsCopy } from './reservationLocale';

export default function ReservationTotals({ pricing, pickedUp = false, sandboxPaid = false }) {
    return <dl className="reservation-totals">
        <div><dt>{draftsCopy.subtotal}</dt><dd><bdi>{pricing.currency} {displayPrice(pricing.subtotal)}</bdi></dd></div>
        <div><dt>{draftsCopy.fee}</dt><dd><bdi>{pricing.currency} {displayPrice(pricing.service_fee)}</bdi></dd></div>
        <div><dt>{pickedUp ? (arabic ? 'إجمالي الإيصال' : 'Receipt total') : sandboxPaid ? (arabic ? 'إجمالي الحجز' : 'Reservation total') : draftsCopy.due}</dt><dd><bdi>{pricing.currency} {displayPrice(pricing.total)}</bdi></dd></div>
    </dl>;
}
