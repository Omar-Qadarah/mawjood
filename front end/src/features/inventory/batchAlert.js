export function batchAlert(batch, today) {
    if (batch.onHand <= 0) return null;
    if (batch.status && batch.status !== 'active') return batch.status;
    const days = (Date.parse(batch.expiry) - Date.parse(today)) / 86400000;
    if (days < 0) return 'expired';
    if (days === 0) return 'today';
    return days <= 30 ? 'soon' : null;
}

export const batchLabels = {
    quarantined: { ar: 'قيد العزل', en: 'Quarantined' },
    inactive: { ar: 'دفعة موقوفة', en: 'Inactive batch' },
    recalled: { ar: 'مسحوبة', en: 'Recalled' },
    damaged: { ar: 'تالفة', en: 'Damaged' },
    expired: { ar: 'منتهية الصلاحية', en: 'Expired' },
    today: { ar: 'تنتهي اليوم', en: 'Expires today' },
    soon: { ar: 'تنتهي خلال ٣٠ يومًا', en: 'Expires within 30 days' },
};
