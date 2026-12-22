import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeDraftItems } from '../src/customer/mergeDraftItems.js';

test('repeating keeps existing items and merges numeric and string IDs without double counting', () => {
    const draft = [{ id: '1', quantity: 3 }, { id: 2, quantity: 2 }];
    const request = [{ id: 1, name: 'A', quantity: 1 }, { id: 3, name: 'B', quantity: 4 }];
    const merged = mergeDraftItems(draft, request);
    assert.deepEqual(merged.map(item => item.quantity), [3, 2, 4]);
    assert.deepEqual(mergeDraftItems(merged, request), merged);
    assert.equal(draft.length, 2);
});

test('a larger repeat quantity replaces the smaller quantity without carrying prices or documents', () => {
    const requested = [{ id: 1, name: 'A', quantity: 3, price: 4, document: 'old' }];
    assert.deepEqual(mergeDraftItems([{ id: 1, quantity: 1 }], requested), [{ id: 1, name: 'A', quantity: 3 }]);
});
