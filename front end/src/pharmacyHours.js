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

// Present shifts by opening day. Keep the stored calendar-day slots intact for availability checks.
export function weeklyShifts(hours) {
    const week = [weekdays[6], ...weekdays.slice(0, 6)].map(([day, label]) => ({
        day, label, slots: hours.filter(slot => slot.day === day)
            .map(({ opens_at: start, closes_at: end }) => ({ start, end }))
            .sort((a, b) => a.start.localeCompare(b.start)),
    }));
    for (const [index, current] of week.entries()) {
        const last = current.slots.at(-1);
        const next = week[(index + 1) % 7];
        const first = next.slots[0];
        if (last?.end === '24:00' && last.start !== '00:00' &&
            first?.start === '00:00' && first.end < last.start) {
            last.end = first.end;
            last.overnight = true;
            next.slots.shift();
            next.continued = true;
        }
    }
    const groups = new Map();
    for (const { day, label, slots, continued } of week) {
        const key = JSON.stringify([slots, !slots.length && !!continued]);
        if (!groups.has(key)) groups.set(key, { days: [], slots, continued });
        groups.get(key).days.push({ day, label });
    }
    return [...groups.values()];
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
