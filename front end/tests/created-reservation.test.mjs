import assert from 'node:assert/strict';
import test from 'node:test';
import { createdReservation, rememberCreatedReservation } from '../src/customer/createdReservation.js';

test('created details belong to the same account, reservation and in-memory navigation only', () => {
    const state = { reservationSent: true };
    const order = { id: 42, status: 'pending', items: [{ name: 'Example' }] };
    rememberCreatedReservation(state, 2, order);
    assert.equal(createdReservation(state, 2, '42'), order);
    assert.equal(createdReservation(state, 3, '42'), null);
    assert.equal(createdReservation(state, 2, '43'), null);
    assert.equal(createdReservation(structuredClone(state), 2, '42'), null);
    assert.deepEqual(state, { reservationSent: true });
});

test('incomplete or non-pending responses require a fresh read', () => {
    for (const order of [{ status: 'pending' }, { status: 'cancelled', items: [] }]) {
        const state = {};
        rememberCreatedReservation(state, 2, { id: 42, ...order });
        assert.equal(createdReservation(state, 2, '42'), null);
    }
});
