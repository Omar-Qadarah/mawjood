import assert from 'node:assert/strict';
import test from 'node:test';
import { readDashboard, saveDashboard, financialSummary, dashboardTotals } from '../src/features/dashboard/dashboardData.js';
import { adminBoard } from '../src/features/admin-dashboard/dashboardConfig.js';

for (const [role, board] of [['owner', { read: readDashboard, save: saveDashboard }], ['admin', adminBoard]]) {
    test(role + ' migrates a legacy layout once and isolates changes between accounts', () => {
        const key = 'mawjood.' + role + '.dashboard.v2';
        const settings = { accountId: 41 };
        const memory = new Map([[key, JSON.stringify({ order: ['pending'], hidden: ['salesTotal'] })]]);
        globalThis.window = { mawjood: { settings } };
        globalThis.localStorage = {
            getItem: key => memory.get(key) ?? null,
            setItem: (key, value) => memory.set(key, value),
            removeItem: key => memory.delete(key),
        };
        try {
            const first = board.read();
            assert.equal(first.order[0], 'pending');
            assert.ok(first.hidden.includes('salesTotal'));
            assert.equal(memory.has(key), false);
            settings.accountId = 42;
            const other = board.read();
            assert.ok(!other.hidden.includes('salesTotal'));
            board.save({ ...other, hidden: ['grossProfit'] });
            settings.accountId = 41;
            assert.deepEqual(board.read(), first);
            memory.set(key + '.41', '{');
            assert.deepEqual(board.read(), other);
            localStorage.getItem = localStorage.setItem = () => { throw new Error('storage disabled'); };
            assert.deepEqual(board.read(), other);
            board.save(first);
        } finally {
            delete globalThis.window;
            delete globalThis.localStorage;
        }
    });
}

test('period totals include pickups without known costs but exclude them from profit', () => {
    const rows = [null, '0.210'].map(profits => ({ dashboard: {
        counts: { bookings: 1, pending: 0, pickups: 0, pickedUp: 1, stock: 0 },
        queue: [],
        series: [{ date: '2026-12-20', sales: '1.105', profits, pickups: 1, excluded: profits === null ? 1 : 0 }],
    } }));
    const result = financialSummary(dashboardTotals(rows).series);
    assert.equal(result.salesTotal, 2.21);
    assert.equal(result.grossProfit, 0.21);
    assert.equal(result.pickups, 2);
    assert.equal(result.excluded, 1);
});
