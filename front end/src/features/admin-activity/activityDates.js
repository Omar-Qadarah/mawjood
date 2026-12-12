export function dateText(value, language, withTime = false) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-JO' : 'en-GB', {
        dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Amman',
    }).format(new Date(value.length === 10 ? value + 'T12:00:00Z' : value));
}

export function validActivityDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || Number(value.slice(0, 4)) < 1000) return '';
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : '';
}

