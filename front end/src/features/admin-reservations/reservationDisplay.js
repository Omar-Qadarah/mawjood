export const reservationStatuses = {
    pending: ['بانتظار الرد', 'Awaiting response'],
    confirmed: ['مؤكّد', 'Confirmed'],
    completed: ['تم الاستلام', 'Picked up'],
    cancelled: ['ملغى', 'Cancelled'],
    rejected: ['مرفوض', 'Rejected'],
    expired: ['منتهي الصلاحية', 'Expired'],
};

export function reservationStatusText(status, language) {
    return reservationStatuses[status]?.[language === 'ar' ? 0 : 1] ?? '—';
}

const dateFormats = new Map();

export function reservationDate(value, language, withTime = false) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    const date = value.length === 10 ? value + 'T12:00:00Z' : value;
    const key = language + (withTime ? '-time' : '-date');
    if (!dateFormats.has(key)) {
        dateFormats.set(key, new Intl.DateTimeFormat(language === 'ar' ? 'ar-JO' : 'en-GB', {
            dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Amman',
        }));
    }
    return dateFormats.get(key).format(new Date(date));
}

export function reservationId(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : 0;
}

export function validDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || Number(value.slice(0, 4)) < 1000) return '';
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : '';
}

