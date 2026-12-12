import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTableText, sortRows } from '../src/components/table/tableValues.js';
import { matchesFilters, matchesReservationQuery, stockIssue, totalPacks } from '../src/features/reservations/ownerReservationFilters.js';
import { matchesStockFilters, stockQuery } from '../src/features/inventory/inventoryFilters.js';

const reservation = {
    id: 123, pharmacyId: 7, code: 'XYZ123', region: 'Amman', state: 'confirmed', dateKey: '2026-12-12',
    medicines: [
        { name: { ar: 'بانادول', en: 'Panadol' }, wanted: 2, held: 2 },
        { name: { ar: 'أدفيل', en: 'Advil' }, wanted: 2, held: 1 },
    ],
};

test('reservation matches bilingual names, codes, and digits copied from RTL text', () => {
    for (const value of ['#١٢٣', '\u200fXYZ۱۲۳', ' advil ', 'بانادول']) {
        assert.ok(matchesReservationQuery(reservation, normalizeTableText(value)));
    }
    assert.equal(matchesReservationQuery(reservation, 'other'), false);
    assert.equal(totalPacks(reservation), 4);
    assert.equal(stockIssue(reservation), true);
});

test('reservation scope and date bounds are inclusive', () => {
    const filters = { from: '2026-12-12', to: '2026-12-12', pharmacy: '7', region: 'Amman', status: 'confirmed' };
    assert.ok(matchesFilters(reservation, filters));
    for (const patch of [{ pharmacy: '8' }, { region: 'Irbid' }, { status: 'pending' }, { from: '2026-12-13' }, { to: '2026-12-11' }]) {
        assert.equal(matchesFilters(reservation, { ...filters, ...patch }), false);
    }
});

test('inventory search includes ingredients and packages and respects held stock', () => {
    const item = {
        id: 10, listed: true, pharmacyId: 7, batches: [{ onHand: 10, held: 8 }],
        medicine: { name: { en: 'Panadol' }, ingredient: { ar: 'باراسيتامول' }, pack: { en: '24 tablets' } },
    };
    for (const term of ['#10', 'panadol', 'باراسيتامول', '24 tablets']) assert.ok(stockQuery(item, term));
    assert.ok(matchesStockFilters(item, { pharmacy: '7', status: 'low' }));
    assert.equal(matchesStockFilters(item, { status: 'available' }), false);
});

test('sorting preserves original rows and handles numbers in text', () => {
    const rows = [10, 2, 7];
    assert.equal(sortRows(rows, undefined, 0, 'ar'), rows);
    assert.deepEqual(sortRows(rows, String, 1, 'en'), [2, 7, 10]);
    assert.deepEqual(sortRows(rows, Number, -1, 'ar'), [10, 7, 2]);
    assert.deepEqual(rows, [10, 2, 7]);
});
