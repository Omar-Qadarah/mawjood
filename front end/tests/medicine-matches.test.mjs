import test from 'node:test';
import assert from 'node:assert/strict';
import { medicineMatches } from '../src/customer/medicineMatches.js';

const items = [{ en: 'Panadol Tablet', ar: 'بانادول أقراص', generic: ['Paracetamol', null] }];
test('matches either language and ingredients without changing catalog labels', () => {
    for (const query of ['بَانادول', 'اقراص', 'PARACE', 'panadol']) {
        assert.equal(medicineMatches(items, query, 'ar')[0].term, items[0].ar);
    }
});
test('offers corrections for a single edit or swap, never over direct matches', () => {
    for (const text of ['Panadlo', 'Panaddol', 'Panadul', 'بنادول']) {
        assert.equal(medicineMatches(items, text, 'en')[0].rank, 2);
    }
    const exact = { ...items[0], en: 'Panadlo' };
    assert.deepEqual(medicineMatches([...items, exact], 'Panadlo', 'en').map(row => row.term), ['Panadlo']);
});
test('limits displayed items and skips short or unrelated input', () => {
    assert.equal(medicineMatches(Array(10).fill(items[0]), 'pa', 'en').length, 5);
    for (const query of ['p', 'xyzxyz', '']) assert.deepEqual(medicineMatches(items, query, 'en'), []);
});
