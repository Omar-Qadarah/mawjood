const methods = {
    card: ['عمليات البطاقة', 'Card transactions'],
    cash: ['مدفوع نقدًا', 'Cash paid'],
    awaiting: ['بانتظار دفع البطاقة', 'Awaiting card payment'],
    processing: ['جارٍ الاسترداد', 'Refund pending'],
    refunded: ['مسترد بالكامل', 'Fully refunded'],
    review: ['بحاجة لمراجعة الاسترداد', 'Refund needs review'],
};

export function paymentFilter(value) {
    return Object.hasOwn(methods, value) ? value : '';
}

export default function PaymentFilter({ language, value, onChange }) {
    const ar = language === 'ar';
    return <select aria-label={ar ? 'حالة الدفع' : 'Payment status'} value={value}
        onChange={event => onChange({ payment: event.target.value })}>
        <option value="">{ar ? 'كل عمليات الدفع' : 'All payments'}</option>
        {Object.entries(methods).map(([key, label]) => <option key={key} value={key}>{label[ar ? 0 : 1]}</option>)}
    </select>;
}
