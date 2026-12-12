export const customerStatuses = {
    active: ['نشط', 'Active'],
    inactive: ['غير نشط', 'Inactive'],
    anonymized: ['مجهول الهوية', 'Anonymized'],
};

const bookingStatuses = {
    pending: ['بانتظار الرد', 'Awaiting response'],
    confirmed: ['مؤكّد', 'Confirmed'],
    rejected: ['مرفوض', 'Rejected'],
    cancelled: ['ملغى', 'Cancelled'],
    completed: ['تم الاستلام', 'Picked up'],
    expired: ['منتهي الصلاحية', 'Expired'],
};

export function customerStatus(customer) {
    if (customer.anonymized_at) return 'anonymized';
    return customer.is_active ? 'active' : 'inactive';
}

export function customerStatusText(status, language) {
    return customerStatuses[status][language === 'ar' ? 0 : 1];
}

export function bookingStatusText(status, language) {
    return bookingStatuses[status]?.[language === 'ar' ? 0 : 1] ?? '—';
}

export function formatCustomerDate(value, language, withTime = false) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-JO' : 'en-GB', {
        dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Amman',
    }).format(new Date(value));
}

