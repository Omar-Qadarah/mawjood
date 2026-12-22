import { useEffect, useRef, useState } from 'react';
import { Icon, Notice } from '../admin/ui';
import { refreshCheckout, startCheckout } from '../services/checkout';
import { arabic, language } from './reservationLocale';

const historyCheckoutKey = id => 'mawjood:history-checkout:' + id;
export const paymentUpdateKey = id => 'mawjood:payment-update:' + id;

export function clearHistoryCheckout(id) {
    const key = historyCheckoutKey(id);
    try {
        if (sessionStorage.getItem(key)?.split(':')[0] === 'details') {
            localStorage.setItem(key, String(Date.now()));
        }
        sessionStorage.removeItem(key);
    } catch { /* Storage may be disabled. The server still verifies payment. */ }
}

export function finishCheckoutReturn(id) {
    const url = new URL(window.location.href);
    const params = url.searchParams;
    if (params.get('reservation') !== String(id) || !params.has('checkout')) return;
    params.delete('checkout');
    if (params.get('page') === 'details') params.delete('page');
    window.history.replaceState(window.history.state, '', url);
}

export function historyCheckoutReturn(query) {
    const id = query.get('reservation');
    const outcome = query.get('checkout');
    if (!/^\d+$/.test(id ?? '') || !['returned', 'cancelled'].includes(outcome)) return null;

    let saved;
    try { saved = sessionStorage.getItem(historyCheckoutKey(id)); } catch { return null; }
    if (!saved) return null;
    const [page, checkoutLanguage] = saved.split(':');

    return '/my-reservations?' + new URLSearchParams({
        reservation: id, checkout: outcome, page, lang: checkoutLanguage || query.get('lang') || language,
    });
}

export function StripePaymentButton({ amount, code, busy, paid = false, onClick }) {
    const label = paid ? (arabic ? 'تم الدفع عبر Stripe' : 'Stripe payment complete')
        : (arabic ? 'محاكاة الدفع عبر Stripe' : 'Simulate payment with Stripe');
    const title = busy ? (arabic ? 'جارٍ فتح Stripe…' : 'Opening Stripe…') : `${label} · USD ${amount}`;

    return <button className="button secondary stripe-payment-button" type="button" disabled={busy || paid} title={title} aria-busy={busy}
        aria-label={`${label} · ${code} · USD ${amount}`} onClick={onClick}>
        <Icon name="card" />
    </button>;
}

export default function PickupCheckout({ reservation, page, onUpdated, checkoutReturn, details = false }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [interrupted, setInterrupted] = useState(false);
    const hosted = useRef(null);
    const starting = useRef(false);
    const releaseCheckout = useRef(null);
    const checkout = reservation.stripe_sandbox;
    const returned = checkoutReturn?.id === String(reservation.id);
    const paid = Boolean(reservation.stripe_sandbox?.paid || reservation.payment?.method === 'stripe_test');
    const returnError = returned && !paid ? checkoutReturn.error : '';
    const cancellation = !paid && (interrupted || (returned && checkoutReturn.outcome === 'cancelled'));
    const declined = !paid && checkout?.last_attempt_failed;

    const [verification, setVerification] = useState('idle');
    const needsVerification = details && !paid && checkout?.can_refresh &&
        (verification === 'unknown' || (verification === 'idle' && Boolean(returnError)));
    const [verifying, setVerifying] = useState(false);

    async function checkPayment() {
        if (verifying || paid) return;
        setVerifying(true);
        try {
            const { data } = await refreshCheckout(reservation.id);
            if (data?.paid) onUpdated();
            else setVerification('unpaid');
        } catch {
            setVerification('unknown');
            setError(arabic ? 'تعذّر التحقق من الدفع.' : 'Unable to verify payment.');
        } finally {
            setVerifying(false);
        }
    }


    useEffect(() => {
        if (paid) releaseCheckout.current?.();
    }, [paid]);
    useEffect(() => () => releaseCheckout.current?.(), []);

    useEffect(() => {
        if (!details || paid) return;
        function verifyOnReturn() {
            if (!hosted.current?.closed) return;
            hosted.current = null;
            releaseCheckout.current?.();
            setInterrupted(true);
            refreshCheckout(reservation.id).catch(() => setVerification('unknown')).finally(onUpdated);
        }
        function checkoutReturned(event) {
            if (event.key !== historyCheckoutKey(reservation.id) || !event.newValue || !hosted.current) return;
            hosted.current = null;
            releaseCheckout.current?.();
        }
        window.addEventListener('storage', checkoutReturned);
        window.addEventListener('focus', verifyOnReturn);
        const interval = window.setInterval(verifyOnReturn, 1000);
        return () => {
            window.removeEventListener('storage', checkoutReturned);
            window.removeEventListener('focus', verifyOnReturn);
            window.clearInterval(interval);
        };
    }, [details, onUpdated, paid, reservation.id]);

    const showPaid = details && paid && checkout?.amount_usd != null;
    if (!checkout?.can_start && !showPaid && !returnError && !cancellation && !declined) return null;

    async function openCheckout() {
        if (paid || !checkout?.can_start) return;
        if (hosted.current && !hosted.current.closed) {
            hosted.current.focus();
            return;
        }
        if (starting.current) return;
        starting.current = true;
        try {
            if (details && navigator.locks) {
                await navigator.locks.request(historyCheckoutKey(reservation.id), { ifAvailable: true }, async lock => {
                    if (!lock) {
                        setError(arabic ? 'صفحة الدفع مفتوحة في تبويب آخر.' : 'Checkout is open in another tab.');
                        return;
                    }
                    const untilClosed = new Promise(resolve => { releaseCheckout.current = resolve; });
                    if (await launchCheckout()) await untilClosed;
                    releaseCheckout.current = null;
                });
            } else {
                await launchCheckout();
            }
        } finally {
            starting.current = false;
        }
    }

    async function launchCheckout() {
        const tab = details ? window.open('about:blank', '_blank') : null;
        setBusy(true);
        setError('');
        setInterrupted(false);
        try {
            const { data } = await startCheckout(reservation.id);
            if (data.url) {
                const value = `${details ? 'details' : page}:${language}`;
                if (tab && !tab.closed) {
                    try { tab.sessionStorage.setItem(historyCheckoutKey(reservation.id), value); } catch { /* Use the default return route. */ }
                    tab.opener = null;
                    hosted.current = tab;
                    tab.location.replace(data.url);
                    onUpdated();
                    return true;
                } else if (!tab) {
                    try { sessionStorage.setItem(historyCheckoutKey(reservation.id), value); } catch { /* Use the default return route. */ }
                    window.location.assign(data.url);
                } else {
                    setInterrupted(true);
                    onUpdated();
                }
            } else {
                tab?.close();
                onUpdated();
            }
        } catch (exception) {
            tab?.close();
            setError(arabic ? 'تعذّر بدء الدفع. حاول مجددًا.' : exception.message);
        } finally {
            setBusy(false);
        }
        return false;
    }

    return <div className="pickup-checkout" data-checkout-id={details ? reservation.id : undefined}>
        {needsVerification ? <button type="button" className="button secondary payment-status-check" disabled={verifying || busy} aria-busy={verifying} onClick={checkPayment}>
            {arabic ? "التحقق من حالة الدفع" : "Check payment status"}
        </button> : (checkout?.can_start || showPaid) && <StripePaymentButton amount={checkout.amount_usd} code={reservation.code} busy={busy}
            paid={paid} onClick={openCheckout} />}
        <Notice error>{!paid && (error || (declined && (arabic
            ? 'رفض Stripe البطاقة. يمكنك المحاولة مرة أخرى.' : 'The card was declined. You can try again.')) || (verification === 'idle' && returnError))}</Notice>
        {cancellation && !declined && <p className="table-secondary" role="status">{arabic
            ? 'أُغلقت صفحة الدفع قبل إتمام العملية. يمكنك إعادة المحاولة.' : 'Checkout closed before payment. You can try again.'}</p>}
    </div>;
}
