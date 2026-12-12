const labels = {
    cash_paid: ['مدفوع', 'Paid', 'completed'],
    card_paid: ['مدفوع', 'Paid', 'completed'],
    card_pending: ['بانتظار الدفع', 'Awaiting payment', 'pending'],
    card_unpaid: ['غير مدفوع', 'Unpaid', 'expired'],
    card_refunded: ['مستردّ', 'Refunded', 'expired'],
    card_partially_refunded: ['مستردّ جزئيًا', 'Partially refunded', 'expired'],
};

export default function ReservationPaymentBadge({ status, language }) {
    const label = labels[status];
    if (!label) return null;

    return <span className="owner-portal-badge" data-payment-status={status} data-status={label[2]}>
        {label[language === 'ar' ? 0 : 1]}
    </span>;
}
