export const weekdays = [
    ['sunday', 'Sunday'], ['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'],
    ['thursday', 'Thursday'], ['friday', 'Friday'], ['saturday', 'Saturday'],
];

export function formatHours(hours, labels = {}) {
    if (!hours) return null;
    if (!Array.isArray(hours)) return Object.entries(hours).map(([day, value]) => (labels.days?.[day] ?? day) + ' · ' + String(value)).join('\n');

    return hours.filter(slot => slot?.opens_at && slot?.closes_at)
        .map(slot => (labels.days?.[slot.day] ?? weekdays.find(([day]) => day === slot.day)?.[1] ?? slot.date ?? '') +
            ' · ' + (slot.opens_at === '00:00' && slot.closes_at === '24:00'
                ? (labels.allDay ?? 'Open 24 hours') : slot.opens_at + '–' + slot.closes_at)).join('\n');
}

export function formatWeeklyHours(hours, labels = {}) {
    if (!Array.isArray(hours)) return formatHours(hours, labels);

    const slots = hours.filter(slot => slot?.opens_at && slot?.closes_at);
    const regular = slots.filter(slot => slot.day);
    const dates = slots.filter(slot => !slot.day);
    const schedule = regular.length ? weekdays.map(([day, label]) => {
        const daily = regular.filter(slot => slot.day === day);
        return daily.length ? formatHours(daily, labels) : (labels.days?.[day] ?? label) + ' · ' + (labels.closed ?? 'Closed');
    }) : [];

    return [...schedule, formatHours(dates, labels)].filter(Boolean).join('\n');
}
