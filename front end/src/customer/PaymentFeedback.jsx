import Toast from '../components/Toast.jsx';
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
    const tone = state === 'paid' ? 'success' : state === 'checking' ? 'info'
        : ['pending', 'closed'].includes(state) ? 'warning' : 'error';
    const detail = <>
        <div><bdi>{code}</bdi>{amount && <> · <bdi>USD {amount}</bdi></>}</div>
        {state === 'paid' && <div>{t('هذه عملية تجريبية. لم يُخصم مبلغ حقيقي.', 'No real money was charged.')}</div>}
        {['pending', 'unknown'].includes(state) && <div>{t('تابع حالة الحجز قبل محاولة الدفع مجددًا.', 'Check the reservation status before paying again.')}</div>}
    </>;
    return <Toast className="payment-feedback" data-state={state} key={state} tone={tone}
        onDismiss={onDismiss} detail={<div>{detail}</div>}
        action={onRetry && <button type="button" className="mw-toast-review" onClick={onRetry}>
            {t('إعادة المحاولة', 'Try again')}</button>}>
        {captions[state]}
    </Toast>;
}
