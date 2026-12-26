export default function ownerColumns({ inventory, t, archive, tab }) {
    const columns = inventory ? [
        ['medicine', t('الدواء', 'Medicine')],
        ['pharmacy', t('الصيدلية', 'Pharmacy')],
        ['available', t('المتاح', 'Available')],
    ] : [
        archive ? ['reservation', t('رقم الحجز', 'Reservation number')] : ['package', t('الحجز والعبوة', 'Reservation')],
        ...(archive ? [
            ['status', t('الحالة', 'Status')],
            ['payment', t('الدفع', 'Payment')],
            ['region', t('المحافظة', 'Governorate')],
            ['total', t('الإجمالي', 'Total')],
        ] : [
            ['quantity', t('الكمية', 'Qty')],
            ['deadline', tab === 'pending' ? t('المتبقّي للرد', 'Respond by') : t('مهلة الاستلام', 'Pickup by')],
        ]),
    ];

    return columns;
}
