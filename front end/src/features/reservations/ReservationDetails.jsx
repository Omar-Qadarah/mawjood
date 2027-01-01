import Toast from '../../components/Toast.jsx';

import { useEffect, useId, useRef, useState } from 'react';
import { lazy, Suspense } from 'react';
const TodayDocumentViewer = lazy(() => import('./ReservationDocumentViewer.jsx'));
import { reservationStatuses } from '../../data/ownerReservationData.js';
import ReservationPaymentBadge from './ReservationPaymentBadge.jsx';

const kinds = ['prescription', 'identity'];
const demoCode = '482731';
const blankPickup = { code: '', originals: false, error: '' };

export default function ReservationDetails({
    live, actionError, clearActionError, item, language, onClose, onUpdate, onNext, result, onDecision, canAdvance, onExpand, expanded, region, pharmacy, onRefreshDocuments,
}) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const id = useId();
    const heading = useRef(null);
    const [document, setDocument] = useState(null);
    const deadline = item?.state === 'pending' ? item.responseDeadline : item?.pickupDeadline;
    const expiresAt = live && item?.documents ? Date.parse(deadline) : null;
    const [closedAt, setClosedAt] = useState(null);
    const canView = !live || (Number.isFinite(expiresAt) && expiresAt > Date.now() && closedAt !== expiresAt);
    useEffect(() => {
        if (!Number.isFinite(expiresAt)) return;
        let timer;
        function checkDeadline() {
            const remaining = expiresAt - Date.now();
            if (remaining <= 0) {
                setClosedAt(expiresAt);
                setDocument(null);
            } else {
                timer = setTimeout(checkDeadline, Math.min(remaining, 2147483647));
            }
        }
        checkDeadline();
        return () => clearTimeout(timer);
    }, [expiresAt]);
    const source = item?.documentUrls?.[document];
    useEffect(() => {
        if (live && document && !source) setDocument(null);
    }, [live, document, source]);

    const [cancelId, setCancelId] = useState(null);
    const [declining, setDeclining] = useState(false);
    const [pickup, setPickup] = useState(blankPickup);
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
        setDocument(null);
        setCancelId(null);
        setDeclining(false);
        setPickup(blankPickup);
    }, [item?.id]);

    if (!item) return <p className="owner-today-blank">{t('اختر حجزًا من القائمة لعرض تفاصيله.', 'Select a reservation to see its details.')}</p>;

    const digits = value => new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en', { useGrouping: false }).format(value);
    const packs = value => t(value === 0 ? '٠ عبوات' : value === 1 ? 'عبوة واحدة' : value === 2 ? 'عبوتان' : digits(value) + ' عبوات',
        value + (value === 1 ? ' pack' : ' packs'));
    const cancellable = live && item.state === 'confirmed' && !item.paymentStatus && !item.refundStatus && !item.cardCents;
    const expired = item.state === 'expired' || item.state === 'pickupExpired';
    const completed = item.state === 'completed';
    const total = <div className="owner-today-between"><span>{t('إجمالي الحجز', 'Reservation total')}</span>
                    <strong><bdi>{item.total}</bdi> {t('د.أ', 'JOD')}</strong></div>;
    const status = reservationStatuses[item.state][language];
    const formatDate = (value, withTime = false) => {
        const date = value == null || value === '' ? null : new Date(value);
        if (!date || !Number.isFinite(date.getTime())) return '—';
        return new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), {
            dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Amman',
        }).format(date);
    };
    const documentName = kind => kind === 'prescription' ? t('الوصفة', 'Prescription') : t('هوية المستلم', 'Pickup ID');
    const missing = item.documents ? kinds.filter(kind => item.documents[kind] === 'missing') : [];
    const awaitingDocuments = missing.length
        ? t('في انتظار أن يرفع العميل ', 'Waiting for the customer to upload: ') + missing.map(documentName).join(t(' و', ' and ')) + '.' : '';
    const reviewed = item.documents ? kinds.filter(kind => item.documents[kind] === 'reviewed').length : 0;
    const activeHold = item.state === 'pending' || item.state === 'confirmed';
    const approvalProblem = [
        item.medicines.some(medicine => medicine.held < medicine.wanted)
            ? t('التأكيد متوقف لوجود كمية ناقصة.', 'Confirmation is blocked by a stock shortage.') : '',
        awaitingDocuments || (item.documents && reviewed < kinds.length
            ? t('راجع الوصفة وهوية المستلم قبل تأكيد الحجز.', 'Review the prescription and pickup ID before confirming.') : ''),
    ].filter(Boolean).join(' ');
    const locked = item.pickupCodeLocked ?? ((item.attempts || 0) >= 5);
    const errors = {
        format: t('أدخل رمزًا من ٦ أرقام.', 'Enter a six-digit code.'),
        originals: t('أكّد التحقق من أصول الوثائق أولًا.', 'Verify the original documents first.'),
        wrong: t('الرمز غير صحيح. المحاولات المتبقية: ', 'Incorrect code. Attempts remaining: ') + digits(5 - (item.attempts || 0)),
        locked: t('بلغت الحد الأقصى للمحاولات.', 'The attempt limit has been reached.'),
    };
    const message = ({
        confirmed: t('تم تأكيد الحجز', 'Reservation confirmed'),
        rejected: t('تم حفظ قرار الرفض', 'Decline saved'),
        cancelled: t('تم إلغاء الحجز', 'Reservation cancelled'),
        completed: t('تم تأكيد الاستلام', 'Pickup confirmed'),
        expired: t('انتهت مهلة الرد على هذا الحجز.', 'The response deadline has passed.'),
        pickupExpired: t('انتهت مهلة الاستلام.', 'The pickup deadline has passed.'),
    })[result];

    async function completePickup(event) {
        event.preventDefault();
        if (locked || missing.length) return;
        let error = '';
        if (!/^\d{6}$/.test(pickup.code)) error = 'format';
        else if (item.documents && !pickup.originals) error = 'originals';
        else if (live) {
            await onDecision('completed', undefined, pickup);
        } else if (pickup.code !== demoCode) {
            onUpdate({ attempts: (item.attempts || 0) + 1 });
            error = 'wrong';
        } else {
            onDecision('completed');
        }
        setPickup(previous => ({ ...previous, error }));
    }

    return <>
        <header className="owner-today-detail-header">
            <div className="owner-today-detail-heading">
                <h2 ref={heading} tabIndex={-1}>{t('حجز', 'Reservation')} <bdi>{item.code}</bdi></h2>
                <span className="owner-today-status owner-portal-badge" data-status={item.state}>{item.state === 'confirmed' && <span className="owner-today-dot" />}{status}</span>
                {expired && total}
                {region && <span className="owner-reservation-cell">{region}</span>}
            </div>
            <div className="owner-reservation-detail-controls">
            <button className="owner-today-close owner-today-dismiss" type="button" onClick={onClose} aria-label={t('إغلاق تفاصيل الحجز', 'Close reservation details')}>×</button>
            {onExpand && <button type="button" className="owner-today-close owner-reservation-expand"
                aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}
                aria-pressed={expanded} onClick={onExpand}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={expanded ? 'M8 3v5H3m18 0h-5V3M3 16h5v5m8 0v-5h5' : 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5'} />
                </svg>
            </button>}
            </div>
        </header>
        <div className="owner-today-detail-body" data-summary={completed ? 'receipt' : expired ? 'expired' : undefined}>
            {message && <Toast error={['expired', 'pickupExpired'].includes(result)}>{message}</Toast>}
            {['pending', 'confirmed'].includes(item.state) && <p className="owner-today-banner">
                <span className="owner-today-banner-label">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 6v6h4" />
                    </svg>
                    {item.state === 'pending'
                        ? t('متبقّي للرد', 'Time to respond') : t('آخر موعد للاستلام', 'Pickup by')}
                </span>
                <strong>{item.state === 'pending'
                    ? t(digits(item.minutes) + ' دقيقة', item.minutes + ' min') : item.pickup[language]}</strong>
            </p>}
            <section className="owner-today-medicines">
                <div className="owner-today-between"><h3>{completed ? t('الأدوية المستلَمة', 'Picked-up medicines') : t('الأدوية المطلوبة', 'Reserved medicines')}</h3>
                    <small>{t(item.medicines.length === 1 ? 'دواء واحد' : item.medicines.length === 2 ? 'دواءان' : digits(item.medicines.length) + ' أدوية',
                        item.medicines.length + (item.medicines.length === 1 ? ' medicine' : ' medicines'))}</small></div>
                <div>{item.medicines.map(medicine => (
                    <div className="owner-today-medicine" key={medicine.name.en + medicine.pack.en}>
                        <div><strong>{medicine.name[language]}</strong><small>{medicine.pack[language]}</small>
                            {medicine.requiresPrescription && <span className="owner-today-med-badge">{t('يحتاج وصفة', 'Prescription required')}</span>}
                            {activeHold && medicine.held < medicine.wanted && <span className="owner-today-med-badge" data-short>{t('كمية ناقصة', 'Quantity short')}</span>}
                        </div>
                        <dl><div><dt>{completed ? t('الكمية', 'Quantity') : t('المطلوب', 'Requested')}</dt><dd>{packs(medicine.wanted)}</dd></div>
                            {activeHold && <div><dt>{t('المحجوز', 'Held')}</dt><dd>{packs(medicine.held)}</dd></div>}</dl>
                    </div>
                ))}</div>
                {!expired && total}
                {item.paymentStatus && <div className="owner-today-between">
                    <span>{item.paymentStatus === 'cash_paid' ? t('نقدًا عند الاستلام', 'Cash at pickup') : t('الدفع عبر Stripe', 'Stripe payment')}</span>
                    <ReservationPaymentBadge status={item.paymentStatus} refund={item.refundStatus} cents={item.cardCents} language={language} />
                </div>}
            </section>
            {item.documents && <section><div className="owner-today-between"><h3>{t('المستندات', 'Documents')}</h3>
                <small>{t(digits(reviewed) + ' / ٢ تمت مراجعته', reviewed + ' / 2 reviewed')}</small></div>
                <div className="owner-today-documents">{kinds.map(kind => (
                    <div className="owner-today-between" key={kind}><div className="owner-today-document-name">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            {kind === 'prescription' ? <path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h6" /> :
                                <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="11" r="2" /><path d="M6 16c1-2 5-2 6 0m3-6h3m-3 4h3" /></>}
                        </svg>
                        <div><strong>{documentName(kind)}</strong><small>
                        {item.documents[kind] === 'missing' ? t('بانتظار الرفع', 'Awaiting upload') :
                            item.documents[kind] === 'reviewed' ? t('تمت المراجعة', 'Reviewed') : t('تحتاج مراجعة', 'Needs review')}
                    </small></div></div>
                        {item.documents[kind] !== 'missing' && activeHold && canView && (!live || item.documentUrls?.[kind]) &&
                            <button type="button" aria-haspopup="dialog" aria-label={t('عرض ', 'View ') + documentName(kind)} onClick={() => setDocument(kind)}>{t('عرض', 'View')}</button>}
                    </div>
                ))}</div>
                {onRefreshDocuments && missing.length > 0 && activeHold && canView &&
                    <button type="button" className="today-outline owner-document-refresh" onClick={onRefreshDocuments}>{t('التحقق من وصول المستندات', 'Check for uploaded documents')}</button>}
            </section>}
            {item.customer && <section>
                <h3>{t('بيانات الزبون', 'Customer details')}</h3>
                <dl className="owner-reservation-meta owner-contact">
                    <div><dt>{t('الاسم', 'Name')}</dt><dd dir="auto">{item.customer.name}</dd></div>
                    {item.customer.email && <div><dt>{t('البريد الإلكتروني', 'Email')}</dt><dd><bdi dir="ltr">{item.customer.email}</bdi></dd></div>}
                    {item.customer.phone && <div><dt>{t('رقم الهاتف', 'Phone')}</dt><dd><bdi dir="ltr">{item.customer.phone}</bdi></dd></div>}
                </dl>
            </section>}
            {item.note && <section><h3>{t('ملاحظة العميل', 'Customer note')}</h3><p>{item.note[language]}</p></section>}
            {pharmacy && item.history && <>
                <dl className="owner-reservation-meta">
                    <div><dt>{t('الصيدلية', 'Pharmacy')}</dt><dd>{pharmacy}</dd></div>
                    <div><dt>{t('تاريخ الحجز', 'Reservation date')}</dt><dd><time dateTime={item.dateKey}>{formatDate(item.placedAt)}</time></dd></div>
                </dl>
                <section className="owner-history-panel">
                    <h3>{t('سجل تغيّر الحالة', 'Status history')}</h3>
                    <ol className="owner-reservation-history">
                        {item.history.map(({ state, at }, index) => <li key={at + '-' + index}>
                            <strong data-status={state}>{reservationStatuses[state][language]}</strong><time dateTime={typeof at === 'string' ? at : Number.isFinite(at) ? new Date(at).toISOString() : undefined}>{formatDate(at, true)}</time>
                        </li>)}
                    </ol>
                </section>
            </>}
        </div>

        {actionError && <Toast error onDismiss={clearActionError}>{actionError}</Toast>}
        {message && canAdvance && <div className="owner-today-actions"><button type="button" className="owner-today-primary" onClick={onNext}>{t('الحجز التالي', 'Next reservation')}</button></div>}
        {!message && item.state === 'pending' && (declining ? (
            <form className="owner-today-decline" onSubmit={event => {
                event.preventDefault();
                const reason = new FormData(event.currentTarget).get('reason');
                if (reason) onDecision('rejected', reason);
            }}>
                <label htmlFor={id + '-reason'}>{t('سبب الرفض', 'Reason for declining')}</label>
                <select name="reason" id={id + '-reason'} required autoFocus>
                    <option value="">{t('اختر السبب', 'Choose a reason')}</option>
                    <option value="stock">{t('المخزون غير كافٍ', 'Insufficient stock')}</option>
                    <option value="package">{t('تعذّر تجهيز العبوة', 'Package unavailable')}</option>
                    <option value="other">{t('سبب آخر', 'Other reason')}</option>
                </select>
                <div className="owner-today-actions"><button className="destructive-action" type="submit">{t('إرسال قرار الرفض', 'Decline reservation')}</button>
                    <button type="button" onClick={() => setDeclining(false)}>{t('رجوع', 'Back')}</button></div>
            </form>
        ) : <div className="owner-today-actions">
            <button className="owner-today-primary" type="button" disabled={Boolean(approvalProblem)}
                aria-describedby={approvalProblem ? id + '-approval' : undefined} onClick={() => onDecision('confirmed')}>{t('تأكيد الحجز', 'Confirm reservation')}</button>
            <button type="button" className="destructive-action" onClick={() => setDeclining(true)}>{t('رفض الحجز', 'Decline')}</button>
            {approvalProblem && <p className="owner-today-warning" id={id + '-approval'}>{approvalProblem}</p>}
        </div>)}
        {cancellable
            && result !== 'cancelled' && result !== 'completed' && (
            cancelId === item.id ? <div role="group" aria-labelledby={id + '-cancel'}>
                <p className="owner-today-warning" id={id + '-cancel'}>{t(
                    'هل تريد إلغاء الحجز؟ ستتحرّر الكميات المحجوزة ولن يعود رمز الاستلام صالحًا.',
                    'Cancel this reservation? This releases the held stock and invalidates the pickup code.',
                )}</p>
                <div className="owner-today-actions">
                    <button type="button" autoFocus onClick={() => setCancelId(null)}>{t('الاحتفاظ بالحجز', 'Keep reservation')}</button>
                    <button type="button" className="destructive-action" onClick={() => onDecision('cancelled')}>{t('تأكيد الإلغاء', 'Confirm cancellation')}</button>
                </div>
            </div> : <div className="owner-today-actions">
                <button type="button" className="destructive-action" onClick={() => setCancelId(item.id)}>{t('إلغاء الحجز', 'Cancel reservation')}</button>
            </div>
        )}
        {item.state === 'confirmed' && (!cancellable || cancelId !== item.id) && result !== 'cancelled' && (['succeeded', 'partial', 'pending', 'requires_action'].includes(item.refundStatus) ?
            <p role="alert" className="owner-today-warning">{t('التسليم متوقف بسبب استرداد دفعة البطاقة.', 'Pickup is blocked because of a card refund.')}</p> : missing.length ?
            <p className="owner-today-pickup">{awaitingDocuments} {t('تحقّق من وصول المستندات قبل تأكيد الاستلام.', 'Check for the missing documents before confirming pickup.')}</p> :
            <form className="owner-today-pickup" onSubmit={completePickup} noValidate>
                {item.documents && <label className="owner-today-check"><input type="checkbox" checked={pickup.originals} disabled={locked}
                    onChange={event => setPickup({ ...pickup, originals: event.target.checked })} />{t('تحققت من أصل الوصفة وهوية المستلم.', 'I verified the original prescription and pickup ID.')}</label>}
                <label htmlFor={id + '-code'}>{t('رمز الاستلام من العميل', 'Customer pickup code')}</label>
                <input id={id + '-code'} className="owner-today-code" dir="ltr" inputMode="numeric" autoComplete="off" value={pickup.code}
                    disabled={locked} aria-invalid={Boolean(pickup.error || locked)} onChange={event => setPickup({ ...pickup, error: '',
                        code: event.target.value.replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit)).replace(/\D/g, '').slice(0, 6) })} />
                {!live && <small>{t('رمز المعاينة', 'Preview code')} <bdi>{demoCode}</bdi></small>}
                {locked ? <p className="owner-today-warning" role="alert">{errors.locked}</p>
                    : pickup.error && <Toast error key={item.attempts}>{errors[pickup.error]}</Toast>}
                <div className="owner-today-actions"><button className="owner-today-primary" type="submit" disabled={locked}>{t('تأكيد الاستلام', 'Confirm pickup')}</button></div>
            </form>)}

        {document && activeHold && canView && (!live || source) && <Suspense fallback={null}><TodayDocumentViewer name={documentName(document)} language={language} kind={document} live={live}
            reservationCode={item.code} medicines={item.medicines.filter(medicine => medicine.requiresPrescription)}
            source={source}
            canReview={item.state === 'pending' && item.documents[document] === 'received'} onClose={() => setDocument(null)}
            onReview={() => { onUpdate({ documents: { ...item.documents, [document]: 'reviewed' } }); setDocument(null); }} /></Suspense>}
    </>;
}

