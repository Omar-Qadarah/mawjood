const formatters = new Map();

export function dateText(value, language, withTime = false) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—';
    const locale = language === 'ar' ? 'ar-JO' : 'en-GB';
    const key = withTime ? locale + '-time' : locale;
    if (!formatters.has(key)) {
        formatters.set(key, new Intl.DateTimeFormat(locale, {
            dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}), timeZone: 'Asia/Amman',
        }));
    }
    return formatters.get(key).format(new Date(value.length === 10 ? value + 'T12:00:00Z' : value));
}

export function validActivityDay(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '') || Number(value.slice(0, 4)) < 1000) return '';
    const date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value ? value : '';
}

