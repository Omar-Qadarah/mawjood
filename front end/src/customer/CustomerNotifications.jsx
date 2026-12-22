import { alreadyAnnounced, rememberReservationFeedback } from './reservationFeedback.js';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import './LiveNotice.css';
import LiveNotice from './LiveNotice.jsx';
import { useNavigate } from 'react-router';
import useLiveRead from '../hooks/useLiveRead.js';
import { useEffect, useRef, useState } from 'react';
import { importLegacyNotificationState, listCustomerNotifications, updateCustomerNotifications } from '../services/customerNotifications';
import CustomerNotificationRow from './CustomerNotificationRow.jsx';

const labels = {
    pending: ['تم إرسال طلب الحجز', 'Reservation request sent'],
    confirmed: ['الصيدلية أكّدت حجزك', 'Your reservation was confirmed'],
    rejected: ['رفضت الصيدلية الحجز', 'Reservation declined'],
    completed: ['تم الاستلام', 'Pickup completed'],
    cancelled: ['أُلغي الحجز', 'Reservation cancelled'],
    expired: ['انتهت مهلة الحجز', 'Reservation expired'],
    pickup_reminder: ['اقترب آخر موعد للاستلام', 'Pickup deadline approaching'],
    paid: ['تم تأكيد الدفع', 'Payment confirmed'],
    payment_failed: ['فشل الدفع', 'Payment failed'],
    refund_started: ['بدأت معالجة الاسترداد', 'Refund processing started'],
    refund_review: ['الاسترداد يحتاج متابعة', 'Refund needs review'],
    refunded: ['استُردّ مبلغ الحجز', 'Reservation payment refunded'],
};
const rejectionReasons = {
    insufficient_stock: ['الكمية المتوفرة غير كافية', 'Insufficient stock'],
    medicine_unavailable: ['الدواء غير متوفر', 'Medicine unavailable'],
    prescription_unverified: ['تعذّر التحقق من الوصفة الطبية', 'Could not verify the prescription'],
    unable_to_fulfill: ['تعذّر تجهيز الحجز للاستلام', 'Unable to prepare the reservation'],
};

export default function CustomerNotifications({ language, accountId, open, onCount, onFocusTrigger }) {
    const navigate = useNavigate();
    const ar = language === 'ar';
    const t = (arText, enText) => ar ? arText : enText;
    const date = new Intl.DateTimeFormat(ar ? 'ar-JO' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman' });
    const usd = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-US', { style: 'currency', currency: 'USD', currencyDisplay: 'code' });
    const [result, setResult] = useState(null);
    const [category, setCategory] = useState('');
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!open) {
            setCategory('');
            return;
        }
        setNow(Date.now());
        const interval = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(interval);
    }, [open]);
    const relative = new Intl.RelativeTimeFormat(ar ? 'ar' : 'en', { numeric: 'auto' });
    function since(value) {
        const mins = Math.max(0, Math.floor((now - Date.parse(value)) / 60000));
        if (!mins) return t('الآن', 'Just now');
        if (mins < 60) return relative.format(-mins, 'minute');
        if (mins < 1440) return relative.format(-Math.floor(mins / 60), 'hour');
        return relative.format(-Math.floor(mins / 1440), 'day');
    }
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [revision, retry] = useState(0);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const action = useRef(null), readRequest = useRef(null), moreRequest = useRef(null);
    const body = useRef(null), focused = useRef(false);

    useEffect(() => {
        if (!accountId) { onCount(0); return; }
        if (action.current) return;
        const controller = new AbortController();
        readRequest.current = controller;
        importLegacyNotificationState(accountId, controller.signal)
            .catch(() => { /* Local flags will be retried on a later refresh. */ })
            .then(() => listCustomerNotifications(unreadOnly, undefined, controller.signal, category))
            .then(response => {
                if (controller.signal.aborted) return;
                setResult(response);
                setError('');
                onCount(response.unread_count);
            })
            .catch(() => { if (!controller.signal.aborted) setError('load'); });
        return () => { controller.abort(); moreRequest.current?.abort(); };
    }, [accountId, open, onCount, unreadOnly, category, revision]);

    const [notices, setNotices] = useState([]);
    const notice = notices[0];
    useEffect(() => {
        if (!open && notice?.event === 'pending') rememberReservationFeedback(notice.reservation_id, notice.event);
    }, [notice, open]);
    useEffect(() => () => action.current?.abort(), [accountId]);

    useLiveRead('notifications', !!accountId && !busy && !loadingMore,
        JSON.stringify([accountId, open, unreadOnly, category, revision]), async signal => {
            let page = await listCustomerNotifications(unreadOnly, undefined, signal, category);
            const rows = new Map(page.data.map(item => [item.id, item]));
            const unread = page.unread_count;
            while (open && page.next_cursor && rows.size < result?.data.length) {
                page = await listCustomerNotifications(unreadOnly, page.next_cursor, signal, category);
                for (const item of page.data) rows.set(item.id, item);
            }
            return { ...page, unread_count: unread, data: [...rows.values()] };
        }, response => {
            if (action.current || moreRequest.current) return;
            if (result && !open) {
                const latest = Number(result.data[0]?.id ?? 0);
                const incoming = response.data.filter(item =>
                    !item.read && Number(item.id) > latest && !alreadyAnnounced(item)
                    && !(item.event === 'paid' && document.querySelector('[data-checkout-id]')?.dataset.checkoutId === String(item.reservation_id)));
                const progressed = new Set(response.data.filter(item =>
                    ['confirmed', 'rejected', 'cancelled', 'completed', 'expired'].includes(item.event)
                ).map(item => item.reservation_id));
                const ordered = incoming.reverse();
                if (ordered.length || progressed.size) setNotices(queue => [...queue, ...ordered].filter(item =>
                    item.event !== 'pending' || !progressed.has(item.reservation_id)
                ));
            }
            setResult(response);
            onCount(response.unread_count);
            setError(previous => previous === 'load' ? '' : previous);
        });

    useEffect(() => {
        if (!open) { focused.current = false; return; }
        setNotices([]);
        if (!result || focused.current) return;
        focused.current = true;
        body.current?.querySelector('.reference-alert-row')?.focus({ preventScroll: true });
    }, [open, result]);

    function filter(value) {
        if (unreadOnly === value || busy) return;
        moreRequest.current?.abort();
        setResult(null);
        setError('');
        setUnreadOnly(value);
    }

    async function change(kind, id) {
        if (action.current) return false;
        const controller = new AbortController();
        action.current = controller;
        readRequest.current?.abort();
        moreRequest.current?.abort();
        setBusy(true);
        setError('');
        try {
            const response = await updateCustomerNotifications(kind, id, undefined, controller.signal);
            if (controller.signal.aborted) return false;
            onCount(response.unread_count);
            setResult(current => {
                if (!current) return current;
                if (kind === 'dismiss' && id == null) return { data: [], next_cursor: null, ...response };
                const data = kind === 'dismiss' ? current.data.filter(item => item.id !== id)
                    : current.data.map(item => id == null || item.id === id ? { ...item, read: true } : item);
                return { ...current, data: unreadOnly ? data.filter(item => !item.read) : data, ...response };
            });
            return true;
        } catch {
            if (!controller.signal.aborted) setError('update');
            return false;
        } finally {
            if (action.current === controller) action.current = null;
            if (!controller.signal.aborted) setBusy(false);
        }
    }

    async function loadMore() {
        if (!result?.next_cursor || action.current || moreRequest.current) return;
        const controller = new AbortController();
        moreRequest.current = controller;
        setLoadingMore(true);
        try {
            const page = await listCustomerNotifications(unreadOnly, result.next_cursor, controller.signal, category);
            if (controller.signal.aborted) return;
            onCount(page.unread_count);
            setResult(current => ({
                ...page,
                data: [...new Map([...current.data, ...page.data].map(item => [item.id, item])).values()],
            }));
        } catch {
            if (!controller.signal.aborted) setError('load');
        } finally {
            if (moreRequest.current === controller) {
                moreRequest.current = null;
                setLoadingMore(false);
            }
        }
    }

    if (!open) return notice && <LiveNotice event={notice.event} onDismiss={() => setNotices(queue => queue.filter(item => item.id !== notice.id))} key={notice.id} title={[t(...labels[notice.event]), notice.amount_usd_cents != null && usd.format(notice.amount_usd_cents / 100)].filter(Boolean).join(' · ')}
            href={'/my-reservations?reservation=' + notice.reservation_id + '&lang=' + language} />;

    const items = result?.data ?? [];
    const count = result?.unread_count ?? 0;
    return <section ref={body} className="reference-notifications" aria-labelledby="customer-notifications-title">
        <header><h2 id="customer-notifications-title">{t('إشعارات الحجوزات', 'Reservation notifications')}</h2>
            <button type="button" disabled={!count || busy} onClick={async () => {
                if (await change('read')) onFocusTrigger();
            }}>{t('تعليم الكل كمقروء', 'Mark all as read')}</button></header>
        <div className="reference-alert-controls">
            <div role="group" aria-label={t('تصفية الإشعارات', 'Filter notifications')}>
                <button type="button" disabled={busy} aria-pressed={!unreadOnly} onClick={() => filter(false)}>{t('الكل', 'All')}</button>
                <button type="button" disabled={busy} aria-pressed={unreadOnly} onClick={() => filter(true)}>{t('غير المقروء', 'Unread')}</button>
            </div>
            <button type="button" disabled={busy || !result?.has_notifications}
                onClick={async () => { if (await change('dismiss')) onFocusTrigger(); }}>
                {t('حذف الكل', 'Clear all')}
            </button>
        </div>
        {error && <div><Toast error>{error === 'load' ? t('تعذّر تحميل الإشعارات.', 'Could not load notifications.')
            : t('تعذّر تحديث الإشعار.', 'Could not update the notification.')}</Toast>
            <button type="button" onClick={() => retry(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></div>}
        {!accountId ? <p>{t('سجّل الدخول لعرض إشعارات حجوزاتك.', 'Sign in to see reservation notifications.')}</p>
            : !result && !error ? <Skeleton variant="notification" count={3} label={t('جارٍ التحميل…', 'Loading…')} />
                : result && !items.length && <p>{unreadOnly ? t('لا توجد إشعارات غير مقروءة.', 'No unread notifications.')
                    : t('لا توجد إشعارات بعد.', 'No notifications yet.')}</p>}
        <select className="alert-category" aria-label={t('نوع الإشعار', 'Notification type')} value={category}
            disabled={busy} onChange={event => {
                moreRequest.current?.abort();
                setResult(null);
                setCategory(event.target.value);
            }}>
            <option value="">{t('كل الأنواع', 'All types')}</option>
            <option value="bookings">{t('الحجوزات', 'Reservations')}</option>
            <option value="payments">{t('الدفع', 'Payments')}</option>
            <option value="refunds">{t('الاسترداد', 'Refunds')}</option>
        </select>
        <div className="reference-alert-list">
            {items.map(item => {
                const href = '/my-reservations?' + new URLSearchParams({ reservation: item.reservation_id, lang: language });
                const pharmacy = (ar && item.pharmacy?.name_ar) || item.pharmacy?.name_en;
                const reason = rejectionReasons[item.decline_reason_code];
                const detail = [
                    pharmacy,
                    item.deadline && date.format(new Date(item.deadline)),
                    reason && t(...reason),
                    item.amount_usd_cents != null && usd.format(item.amount_usd_cents / 100),
                ].filter(Boolean).join(' · ');
                const title = item.refunded_after_expiry
                    ? t('انتهت مهلة الاستلام وتم استرداد المبلغ', 'Pickup deadline passed · payment refunded')
                    : t(...labels[item.event]);
                return <CustomerNotificationRow key={item.id} {...{ title, href, detail }}
                    event={item.event} date={since(item.occurred_at)} exactDate={date.format(new Date(item.occurred_at))} dateTime={item.occurred_at} unread={!item.read}
                    onOpen={async () => { if (item.read || await change('read', item.id)) navigate(href); }}
                    onRemove={async () => {
                        if (!await change('dismiss', item.id)) return false;
                        requestAnimationFrame(() => {
                            const first = body.current?.querySelector('.reference-alert-row');
                            if (first) first.focus({ preventScroll: true });
                            else onFocusTrigger();
                        });
                        return true;
                    }} />;
            })}
        </div>
        {result?.next_cursor && <button type="button" className="reference-alert-more"
            disabled={busy || loadingMore} onClick={loadMore}>{t('عرض المزيد', 'Load more')}</button>}
    </section>;
}
