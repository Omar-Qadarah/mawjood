import test from 'node:test';
import assert from 'node:assert/strict';
import { batchAlert } from '../src/features/inventory/batchAlert.js';

const today = '2026-05-01';
const active = { onHand: 2, status: 'active', expiry: today };

test('batch expiry warnings include today and the 30th day in Amman', () => {
    assert.equal(batchAlert(active, today), 'today');
    assert.equal(batchAlert({ ...active, expiry: '2026-05-31' }, today), 'soon');
    assert.equal(batchAlert({ ...active, expiry: '2026-06-01' }, today), null);
    assert.equal(batchAlert({ ...active, expiry: '2026-04-30' }, today), 'expired');
});

test('blocked stock takes priority over expiry and empty batches stay quiet', () => {
    assert.equal(batchAlert({ ...active, status: 'quarantined' }, today), 'quarantined');
    assert.equal(batchAlert({ ...active, onHand: 0 }, today), null);
});
