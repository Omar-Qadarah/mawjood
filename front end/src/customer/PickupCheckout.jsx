import { useEffect, useRef, useState } from 'react';
import PaymentFeedback from './PaymentFeedback';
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
    const [watchingCheckout, setWatchingCheckout] = useState(false);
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
            setFeedback('unknown');
        } finally {
            setVerifying(false);
        }
    }


    useEffect(() => {
        if (paid) releaseCheckout.current?.();
    }, [paid]);

    const previousPaid = useRef(paid);
    useEffect(() => {
        if (!details) return;
        if (paid && (!previousPaid.current || returned)) setFeedback('paid');
        else if (!paid && !busy && !checking && !hosted.current) {
            if (needsVerification) setFeedback('unknown');
            else if (declined) setFeedback('declined');
            else if (cancellation) setFeedback('closed');
            else if (returned && checkout?.can_refresh) setFeedback('pending');
        }
        previousPaid.current = paid;
    }, [details, paid, returned, needsVerification, declined, cancellation, checking, busy, checkout?.can_refresh]);

    useEffect(() => {
        if (verifying || verification !== 'idle' || !details || !returned || paid || !checkout?.can_refresh || checkoutReturn.outcome !== 'returned') return;
        const controller = new AbortController();
        const retry = setTimeout(async () => {
            try {
                const { data } = await refreshCheckout(reservation.id, controller.signal);
                if (controller.signal.aborted) return;
                if (data?.paid) onUpdated();
                else setVerification('unpaid');
            } catch {
                if (!controller.signal.aborted) setVerification('unknown');
            }
        }, 6000);
        return () => { clearTimeout(retry); controller.abort(); };
    }, [verifying, verification, details, returned, paid, checkout?.can_refresh, checkoutReturn?.outcome, reservation.id, onUpdated]);

    useEffect(() => { onBusy?.(needsVerification || busy || checking || (watchingCheckout && !paid)); }, [needsVerification, busy, checking, onBusy, paid, watchingCheckout]);
    useEffect(() => () => releaseCheckout.current?.(), []);

    useEffect(() => {
        if (!details || paid || !watchingCheckout) return;
        function verifyOnReturn() {
            if (!hosted.current?.closed) return;
            hosted.current = null;
            setWatchingCheckout(false);
            releaseCheckout.current?.();
            setChecking(true);
            setFeedback('checking');
            refreshCheckout(reservation.id).then(({ data }) => {
                if (previousPaid.current) return;
                setFeedback(data?.paid ? 'pending' : 'closed');
                if (!data?.paid) setInterrupted(true);
            }).catch(() => {
                setVerification('unknown');
                // The booking refresh may not have returned can_refresh yet.
                if (!previousPaid.current) setFeedback('unknown');
            }).finally(() => {
                setChecking(false);
                onUpdated();
            });
        }
        function checkoutReturned(event) {
            if (event.key !== historyCheckoutKey(reservation.id) || !event.newValue || !hosted.current) return;
            hosted.current = null;
            setWatchingCheckout(false);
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
    }, [details, onUpdated, paid, reservation.id, watchingCheckout]);

    if (!details && !checkout?.can_start && !returnError && !cancellation && !declined) return null;

    async function openCheckout() {
        if (!navigator.onLine) {
            setError(arabic ? 'أنت غير متصل. لم نفتح صفحة الدفع.' : 'You are offline. Checkout was not opened.');
            return;
        }
        setError('');
        if (needsVerification || paid || disabled || checking || !checkout?.can_start) return;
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
                    try { tab.sessionStorage.setItem(historyCheckoutKey(reservation.id), value); } catch { /* Use the default return route. */ }
                    tab.opener = null;
                    hosted.current = tab;
                    setWatchingCheckout(true);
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
            if (exception.code === 'ERR_NETWORK' || exception.code === 'ECONNABORTED') {
                setVerification('unknown');
                if (details) setFeedback('unknown');
                else setError(arabic ? 'تحقّق من حالة الحجز قبل الدفع مجددًا.' : 'Check the reservation status before paying again.');
                onUpdated();
            } else if ([401, 419].includes(exception.status)) {
                setError(exception.message);
            } else if (details) setFeedback('error');
            else setError(arabic ? 'تعذّر بدء الدفع. حاول مجددًا.' : exception.message);
        } finally {
            setBusy(false);
        }
        return false;
    }

    return <div className="pickup-checkout" data-checkout-id={details ? reservation.id : undefined}>
        {details && feedback && <PaymentFeedback state={feedback}
            code={reservation.code} amount={checkout?.amount_usd} onDismiss={() => setFeedback(null)}
            onRetry={!checking && checkout?.can_start && ['declined', 'closed', 'error'].includes(feedback) ? openCheckout : null} />}
        {needsVerification ? <button type="button" className="button secondary payment-status-check" disabled={verifying || busy} aria-busy={verifying} onClick={checkPayment}>
            {arabic ? "التحقق من حالة الدفع" : "Check payment status"}
        </button> : (checkout?.can_start || (paid && checkout?.amount_usd)) && <StripePaymentButton details={details} disabled={disabled || checking} amount={checkout.amount_usd} code={reservation.code} busy={busy}
            paid={paid} onClick={openCheckout} />}
        <Notice error>{!paid && (details ? error : error || (declined && (arabic
            ? 'رفض Stripe البطاقة. يمكنك المحاولة مرة أخرى.' : 'The card was declined. You can try again.')) || returnError)}</Notice>
        {!details && cancellation && !declined && <p className="table-secondary" role="status">{arabic
            ? 'أُغلقت صفحة الدفع قبل إتمام العملية. يمكنك إعادة المحاولة.' : 'Checkout closed before payment. You can try again.'}</p>}
    </div>;
}
