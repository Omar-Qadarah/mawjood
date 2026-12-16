import { useEffect, useRef, useState } from 'react';
import PaymentFeedback from './PaymentFeedback';
import { Icon, Notice } from '../admin/ui';
import { refreshCheckout, startCheckout } from '../services/checkout';
import { arabic, language } from './reservationLocale';

const historyCheckoutKey = id => 'mawjood:history-checkout:' + id;
export const paymentUpdateKey = id => 'mawjood:payment-update:' + id;

export function clearHistoryCheckout(id) {
    sessionStorage.removeItem(historyCheckoutKey(id));
}

export function historyCheckoutReturn(query) {
    const id = query.get('reservation');
    const outcome = query.get('checkout');
    if (!/^\d+$/.test(id ?? '') || !['returned', 'cancelled'].includes(outcome)) return null;

    const saved = sessionStorage.getItem(historyCheckoutKey(id));
    if (!saved) return null;
    const [page, checkoutLanguage, sort, perPage] = saved.split(':');

    return '/my-reservations?' + new URLSearchParams({
        reservation: id, checkout: outcome, page, ...(sort && { sort }), ...(perPage && { per_page: perPage }), lang: checkoutLanguage || query.get('lang') || language,
    });
}

export function StripePaymentButton({ amount, code, busy, paid = false, onClick, details, disabled }) {
    const label = paid ? (arabic ? 'تم الدفع عبر Stripe' : 'Stripe payment complete')
        : (arabic ? 'محاكاة الدفع عبر Stripe' : 'Simulate payment with Stripe');
    const title = busy ? (arabic ? 'جارٍ فتح Stripe…' : 'Opening Stripe…') : `${label} · USD ${amount}`;

    return <button className="button secondary stripe-payment-button" type="button" disabled={busy || paid || disabled} title={title} aria-busy={busy}
        aria-label={`${label} · ${code} · USD ${amount}`} onClick={onClick}>
        <Icon name="card" />
        {details && <span>{busy || paid ? title : <>{arabic ? 'ادفع عبر Stripe' : 'Pay with Stripe'} · <bdi>USD {amount}</bdi></>}</span>}
    </button>;
}

export default function PickupCheckout({ reservation, page, sort, perPage, onUpdated, checkoutReturn, details = false, disabled, onBusy }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [interrupted, setInterrupted] = useState(false);
    const [checking, setChecking] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const hosted = useRef(null);
    const starting = useRef(false);
    const releaseCheckout = useRef(null);
    const checkout = reservation.stripe_sandbox;
    const returned = checkoutReturn?.id === String(reservation.id);
    const paid = Boolean(reservation.stripe_sandbox?.paid || reservation.payment?.method === 'stripe_test');
    const returnError = returned && !paid ? checkoutReturn.error : '';
    const cancellation = !paid && (interrupted || (returned && checkoutReturn.outcome === 'cancelled'));
    const declined = !paid && checkout?.last_attempt_failed;

    useEffect(() => {
        if (paid) releaseCheckout.current?.();
    }, [paid]);

    const previousPaid = useRef(paid);
    useEffect(() => {
        if (!details) return;
        if (paid && (!previousPaid.current || returned)) setFeedback('paid');
        else if (!paid && !busy && !checking && !hosted.current) {
            if (returnError) setFeedback('unknown');
            else if (declined) setFeedback('declined');
            else if (cancellation) setFeedback('closed');
            else if (returned) setFeedback('pending');
        }
        previousPaid.current = paid;
    }, [details, paid, returned, returnError, declined, cancellation, checking, busy]);

    useEffect(() => {
        if (!details || !returned || paid || !checkout?.can_refresh || checkoutReturn.outcome !== 'returned') return;
        const controller = new AbortController();
        const retry = setTimeout(async () => {
            try {
                const { data } = await refreshCheckout(reservation.id, controller.signal);
                if (!controller.signal.aborted && data?.paid) onUpdated();
            } catch {
                if (!controller.signal.aborted) setFeedback('unknown');
            }
        }, 6000);
        return () => { clearTimeout(retry); controller.abort(); };
    }, [details, returned, paid, checkout?.can_refresh, checkoutReturn?.outcome, reservation.id, onUpdated]);

    useEffect(() => { onBusy?.(busy || checking || Boolean(hosted.current && !paid)); }, [busy, checking, onBusy, paid]);
    useEffect(() => () => releaseCheckout.current?.(), []);

    useEffect(() => {
        if (!details || paid) return;
        function verifyOnReturn() {
            if (!hosted.current?.closed) return;
            hosted.current = null;
            releaseCheckout.current?.();
            setChecking(true);
            setFeedback('checking');
            refreshCheckout(reservation.id).then(({ data }) => {
                setFeedback(data?.paid ? 'pending' : 'closed');
                if (!data?.paid) setInterrupted(true);
            }).catch(() => setFeedback('unknown')).finally(() => {
                setChecking(false);
                onUpdated();
            });
        }
        window.addEventListener('focus', verifyOnReturn);
        const interval = window.setInterval(verifyOnReturn, 1000);
        return () => {
            window.removeEventListener('focus', verifyOnReturn);
            window.clearInterval(interval);
        };
    }, [details, onUpdated, paid, reservation.id]);

    if (!details && !checkout?.can_start && !returnError && !cancellation && !declined) return null;

    async function openCheckout() {
        if (paid || disabled || checking || !checkout?.can_start) return;
        if (hosted.current && !hosted.current.closed) {
            hosted.current.focus();
            return;
        }
        if (starting.current) return;
        setFeedback(null);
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
                const value = [details ? 'details' : page, language, sort, perPage].filter(Boolean).join(':');
                if (tab && !tab.closed) {
                    tab.sessionStorage.setItem(historyCheckoutKey(reservation.id), value);
                    tab.opener = null;
                    hosted.current = tab;
                    tab.location.replace(data.url);
                    onUpdated();
                    return true;
                } else if (!tab) {
                    sessionStorage.setItem(historyCheckoutKey(reservation.id), value);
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
            if (details) setFeedback('error');
            setError(arabic ? 'تعذّر بدء الدفع. حاول مجددًا.' : exception.message);
        } finally {
            setBusy(false);
        }
        return false;
    }

    return <div className="pickup-checkout">
        {details && feedback && <PaymentFeedback state={feedback}
            code={reservation.code} amount={checkout?.amount_usd} onDismiss={() => setFeedback(null)}
            onRetry={!checking && checkout?.can_start && ['declined', 'closed', 'error'].includes(feedback) ? openCheckout : null} />}
        {(checkout?.can_start || (paid && checkout?.amount_usd)) && <StripePaymentButton details={details} disabled={disabled || checking} amount={checkout.amount_usd} code={reservation.code} busy={busy}
            paid={paid} onClick={openCheckout} />}
        <Notice error>{!paid && (error || (declined && (arabic
            ? 'رفض Stripe البطاقة. يمكنك المحاولة مرة أخرى.' : 'The card was declined. You can try again.')) || returnError)}</Notice>
        {cancellation && !declined && <p className="table-secondary" role="status">{arabic
            ? 'أُغلقت صفحة الدفع قبل إتمام العملية. يمكنك إعادة المحاولة.' : 'Checkout closed before payment. You can try again.'}</p>}
    </div>;
}
