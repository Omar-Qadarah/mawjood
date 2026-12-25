const labels = {
    refund_review: ['مراجعة الاسترداد', 'Review refund', 'expired'],
    processing: ['جارٍ الاسترداد', 'Refund pending', 'pending'],
    cash_paid: ['دفع نقدي', 'Cash paid', 'completed'],
    card_paid: ['دفع بالبطاقة', 'Card paid', 'completed'],
    card_pending: ['بانتظار الدفع', 'Awaiting payment', 'pending'],
    card_unpaid: ['غير مدفوع', 'Unpaid', 'expired'],
    card_refunded: ['مستردّ', 'Refunded', 'expired'],
    card_partially_refunded: ['مستردّ جزئيًا', 'Partially refunded', 'expired'],
};

export default function ReservationPaymentBadge({ status, language, refund, cents, bookingState }) {
    const label = refund === 'pending' ? labels.processing
        : ['failed', 'requires_action', 'canceled'].includes(refund) ? labels.refund_review : labels[status];
    if (!label && bookingState) {
        const active = ['pending', 'confirmed'].includes(bookingState);
        return <span className="owner-portal-badge">{language === 'ar'
            ? (active ? 'غير مدفوع' : 'لا ينطبق') : (active ? 'Unpaid' : 'N/A')}</span>;
    }
    if (!label) return null;

    return <span className="owner-portal-badge" data-payment-status={status} data-status={label[2]} data-attention={label === labels.refund_review || undefined}>
        {label[language === 'ar' ? 0 : 1]}
        {cents > 0 && <bdi> · USD {(cents / 100).toFixed(2)}</bdi>}
    </span>;
}
