import test from 'node:test';
import assert from 'node:assert/strict';
import { readSchedule, serializeSchedule } from '../src/features/pharmacies/weeklySchedule.js';

const slot = (day, opens_at, closes_at) => ({day, opens_at, closes_at});
test('preserve overnight, 24-hour, long and date-specific shifts', () => {
    for (const end of ['02:00','08:00','10:00','24:00']) {
        const hours = [{date:'2026-10-11',opens_at:'10:00',closes_at:'13:00'},
            slot('thursday','08:00','24:00'),slot('friday','00:00',end)];
        assert.deepEqual(serializeSchedule(readSchedule(hours)).slots, hours);
    }
});
test('check overlap across the week boundary', () => {
    const entry = (start,end) => ({mode:'custom',ranges:[{start,end}]});
    const schedule = readSchedule([]);
    schedule.exceptions.friday = entry('20:00','02:00');
    schedule.exceptions.saturday = entry('01:00','11:00');
    assert.equal(serializeSchedule(schedule).error,'overlap');
    schedule.exceptions.saturday = entry('02:00','11:00');
    assert.equal(serializeSchedule(schedule).slots.length,3);
    schedule.exceptions.saturday = entry('02:00','');
    assert.equal(serializeSchedule(schedule).error,'incomplete');
});
