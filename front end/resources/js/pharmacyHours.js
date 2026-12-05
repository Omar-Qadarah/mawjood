export const weekdays = [
    ['sunday', 'Sunday'], ['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'],
    ['thursday', 'Thursday'], ['friday', 'Friday'], ['saturday', 'Saturday'],
];

export function formatHours(hours) {
    if (!hours) return null;
    if (!Array.isArray(hours)) return Object.entries(hours).map(([day, value]) => day + ' · ' + String(value)).join('\n');

    return hours.filter(slot => slot?.opens_at && slot?.closes_at)
        .map(slot => (weekdays.find(([day]) => day === slot.day)?.[1] ?? slot.date ?? '') +
            ' · ' + (slot.opens_at === '00:00' && slot.closes_at === '24:00'
                ? 'Open 24 hours' : slot.opens_at + '–' + slot.closes_at)).join('\n');
}
