import assert from 'node:assert/strict';
import test from 'node:test';
import { compactCards, overlaps, packCards } from '../src/features/dashboard/packCards.js';

const card = (key, x, y, w = 100, h = 100) => ({ key, x, y, w, h });
const board = (...cards) => Object.fromEntries(cards.map(item => [item.key, item]));
function arrange(before, width = 430, gap = 10) {
    const snapshot = structuredClone(before);
    const after = compactCards(before, width, gap);
    assert.deepEqual(before, snapshot, 'undo state was mutated');
    assert.deepEqual(Object.keys(after), Object.keys(before));
    const slots = {};
    for (const item of Object.values(after)) {
        const old = before[item.key];
        assert.deepEqual([item.w, item.h], [old.w, old.h]);
        assert.ok(item.x >= 0 && item.x + item.w <= width + .5 && item.y >= 0 && item.y <= old.y);
        for (const other of Object.values(after)) {
            if (other !== item) assert.ok(!overlaps(item, other, gap), item.key + ' crossed ' + other.key);
        }
        slots[item.key] = { x: item.x / width, y: item.y };
    }
    const restored = packCards(Object.values(before), width, gap, slots);
    for (const item of Object.values(after)) {
        assert.ok(Math.abs(restored[item.key].x - item.x) < .01);
        assert.equal(restored[item.key].y, item.y, 'slot moved after save');
    }
    return after;
}

const metrics = [0, 110, 220, 330].map((x, index) => card('metric' + index, x, 0));
const map = card('jordanMap', 0, 110, 100, 376);
const chart = card('financial', 110, 110, 320, 376);
const list = card('upNext', 0, 496, 430, 338);
test('a packed dashboard is a no-op, including the undo history', () => {
    const before = board(...metrics, map, chart, list);
    const after = arrange(before);
    for (const key in after) assert.equal(after[key], before[key]);
});
test('slide a shortened chart up, preserving its new dimensions and all other cards', () => {
    const before = board(...metrics, map, { ...chart, y: 180, h: 306 }, list);
    const after = arrange(before);
    assert.deepEqual(after, { ...before, financial: { ...chart, h: 306 } });
    assert.deepEqual(arrange(after), after);
});
test('a hidden middle metric never pulls the fourth metric or the map along', () => {
    const before = board(metrics[0], metrics[2], metrics[3], map, chart, list);
    assert.deepEqual(arrange(before), { ...before, metric2: { ...metrics[2], x: 110 } });
});
test('a card directly under a moving card stays fixed if it had no opening', () => {
    const before = board(card('a', 0, 55, 430), card('b', 0, 165, 430));
    assert.deepEqual(arrange(before), { ...before, a: card('a', 0, 0, 430) });
});
test('slide both ways around a short obstacle without swapping sides with a neighbor', () => {
    for (const [x, target] of [[0, 110], [110, 0]]) {
        const before = board(card('overhead', x, 0), card('moving', x, 110));
        assert.deepEqual(arrange(before, 210), { ...before, moving: card('moving', target, 0) });
    }
});
test('a gap behind a blocking card cannot be used', () => {
    const before = board(card('wide', 0, 0, 210), card('held', 0, 110), card('blocker', 110, 110));
    assert.equal(arrange(before).held, before.held);
});
test('fractional geometry remains valid with different heights and a compact gutter', () => {
    const before = board(card('wide', 0, 0, 391.5, 120.75), card('start', 0, 152, 191.75),
        card('end', 199.75, 128.75, 191.75, 154.25), card('bottom', 0, 291, 391.5));
    const after = arrange(before, 391.5, 8);
    assert.deepEqual(after, { ...before, start: { ...before.start, y: 128.75 } });
});
