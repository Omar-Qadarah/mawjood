import { useState } from 'react';
import { Notice } from '../admin/ui';
import { startCheckout } from '../services/checkout';

const historyCheckoutKey = id => 'mawjood:history-checkout:' + id;

export function clearHistoryCheckout(id) {
    sessionStorage.removeItem(historyCheckoutKey(id));
}

export function historyCheckoutReturn(query) {
    const id = query.get('reservation');
    const outcome = query.get('checkout');
    if (!/^\d+$/.test(id ?? '') || !['returned', 'cancelled'].includes(outcome)) return null;

    const page = sessionStorage.getItem(historyCheckoutKey(id));
    if (!page) return null;

    return '/my-reservations?' + new URLSearchParams({ reservation: id, checkout: outcome, page });
}

export default function PickupCheckout({ reservation, page, onUpdated, checkoutReturn }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const checkout = reservation.stripe_sandbox;
    const returned = checkoutReturn?.id === String(reservation.id);
    const paid = reservation.payment?.method === 'stripe_test';
    const returnError = returned && !paid ? checkoutReturn.error : '';
    const cancellation = returned && !paid && checkoutReturn.outcome === 'cancelled';

    if (!checkout?.can_start && !returnError && !cancellation) return null;

    async function openCheckout() {
        setBusy(true);
        setError('');
        try {
            const { data } = await startCheckout(reservation.id);
            if (data.url) {
                sessionStorage.setItem(historyCheckoutKey(reservation.id), String(page));
                window.location.assign(data.url);
            } else {
                onUpdated();
            }
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <div className="pickup-checkout">
        {checkout?.can_start && <button className="button secondary" type="button" disabled={busy}
            aria-label={`Try Stripe test checkout for reservation ${reservation.code} · USD ${checkout.amount_usd}`}
            onClick={openCheckout}>{busy ? 'Opening Stripe…' : `Try Stripe test checkout · USD ${checkout.amount_usd}`}</button>}
        {cancellation && <p className="table-secondary" role="status">Stripe checkout closed. You can still pay at pickup.</p>}
        <Notice error>{error || returnError}</Notice>
    </div>;
}
