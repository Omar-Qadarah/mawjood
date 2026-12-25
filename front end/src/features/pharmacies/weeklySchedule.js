import { weekdays, weeklyShifts } from '../../pharmacyHours.js';

export const week = [weekdays[6], ...weekdays.slice(0, 6)].map(([day]) => day);
export const nextDay = day => week[(week.indexOf(day) + 1) % week.length];
export const emptyRange = () => ({ start: '', end: '' });

function rule(slots) {
    const allDay = slots.length === 1 && slots[0].start === '00:00' && slots[0].end === '24:00';
    return {
        mode: !slots.length ? 'closed' : allDay ? 'all' : 'custom',
        ranges: slots.length && !allDay ? slots.map(({ start, end }) => ({ start, end })) : [emptyRange()],
    };
}

export function readSchedule(hours) {
    const groups = weeklyShifts(hours);
    const common = groups.filter(group => group.slots.length).sort((a, b) => b.days.length - a.days.length)[0];
    const exceptions = {};
    if (common) {
        for (const group of groups) {
            if (group !== common) for (const { day } of group.days) exceptions[day] = rule(group.slots);
        }
    }
    return { regular: rule(common?.slots ?? [emptyRange()]), exceptions, dated: hours.filter(slot => slot.date) };
}

export function rangesFor(entry) {
    if (entry.mode === 'closed') return [];
    if (entry.mode === 'all') return [{ start: '00:00', end: '24:00' }];
    return entry.ranges;
}

// The API stores each interval on its calendar day, including the part after midnight.
export function serializeSchedule(schedule) {
    const slots = [...schedule.dated];
    const add = (day, opens_at, closes_at) => slots.push({ day, opens_at, closes_at });
    for (const day of week) {
        const ranges = rangesFor(schedule.exceptions[day] ?? schedule.regular);
        for (const { start, end } of ranges) {
            if (!start && !end && ranges.length === 1 && !schedule.exceptions[day]) continue;
            if (!start || !end) return { error: 'incomplete', day };
            if (start === end) return { error: 'equal', day };
            if (end < start) {
                add(day, start, '24:00');
                add(nextDay(day), '00:00', end);
            } else add(day, start, end);
        }
    }
    if (slots.length > 100) return { error: 'limit' };
    for (const day of week) {
        const daily = slots.filter(slot => slot.day === day).sort((a,b) => a.opens_at.localeCompare(b.opens_at));
        if (daily.some((slot,i) => i && slot.opens_at < daily[i-1].closes_at)) return { error: 'overlap', day };
    }
    return { slots };
}
