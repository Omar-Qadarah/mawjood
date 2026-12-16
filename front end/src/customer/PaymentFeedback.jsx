import { useEffect, useRef } from 'react';
import { arabic } from './reservationLocale';

const t = (ar, en) => arabic ? ar : en;
const captions = {
    checking: t('جارٍ التحقق من الدفع…', 'Verifying payment…'),
    pending: t('لم يصل تأكيد الدفع بعد', 'Waiting for payment confirmation'),
    paid: t('تم الدفع التجريبي', 'Test payment confirmed'),
    declined: t('رُفضت البطاقة', 'Card declined'),
    closed: t('أُغلقت صفحة الدفع', 'Checkout closed'),
    error: t('تعذّر فتح صفحة الدفع', 'Could not open checkout'),
    unknown: t('تعذّر التحقق من الدفع', 'Could not verify payment'),
};

export default function PaymentFeedback({ state, code, amount, onDismiss, onRetry }) {
    const dialog = useRef(null);
    useEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
    }, []);

    return <dialog ref={dialog} className="payment-feedback" data-state={state}
        aria-labelledby="payment-feedback-title" onCancel={onDismiss}>
        <span aria-hidden="true">{state === 'paid' ? '✓' : state === 'checking' ? '' : '!'}</span>
        <h2 id="payment-feedback-title" aria-live="polite">{captions[state]}</h2>
        <p><bdi>{code}</bdi>{amount && <> · <bdi>USD {amount}</bdi></>}</p>
        {state === 'paid' && <p>{t('هذه عملية تجريبية. لم يُخصم مبلغ حقيقي.', 'No real money was charged.')}</p>}
        {['pending', 'unknown'].includes(state) && <p>{t('تابع حالة الحجز قبل محاولة الدفع مجددًا.', 'Check the reservation status before paying again.')}</p>}
        {onRetry && <button type="button" className="customer-booking-button" onClick={onRetry}>
            {t('إعادة المحاولة', 'Try again')}</button>}
        <button type="button" className="customer-booking-button" onClick={onDismiss}>
            {t('عرض تفاصيل الحجز', 'View reservation details')}</button>
    </dialog>;
}
