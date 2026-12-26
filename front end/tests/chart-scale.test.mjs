import assert from 'node:assert/strict';
import test from 'node:test';
import { chartScale } from '../src/features/dashboard/chartScale.js';

test('count axes have five distinct integer marks including zero', () => {
    for (const values of [[], [0], [1], [3], [8], [-5], [-1, 7], [-29, 31]]) {
        const { min, max, step } = chartScale(values, false);
        assert.ok(Number.isInteger(step) && step >= 1);
        assert.equal(max - min, 4 * step);
        assert.ok(Number.isInteger(min / step));
        assert.ok(min <= Math.min(0, ...values) && max >= Math.max(0, ...values));
    }
});

test('small monetary values keep mill precision', () => {
    assert.equal(chartScale([.003], true).step, .001);
});
