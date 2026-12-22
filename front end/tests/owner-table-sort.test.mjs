import test from 'node:test';
import assert from 'node:assert/strict';
import { sortRows } from '../src/components/table/tableValues.js';

for (const lang of ['ar', 'en']) {
    test('owner sort keeps ties in branch order and extracts each key once (' + lang + ')', () => {
        const rows = ['A10', 'A2', 'A2'].map((code, id) => ({ code, id }));
        let reads = 0;
        const key = row => { reads++; return row.code; };
        assert.deepEqual(sortRows(rows, key, 1, lang).map(row => row.id), [1, 2, 0]);
        assert.equal(reads, rows.length);
        assert.deepEqual(sortRows(rows, key, -1, lang).map(row => row.id), [0, 1, 2]);
        assert.equal(sortRows(rows, key, 0, lang), rows);
        assert.deepEqual(sortRows(rows, row => row.id, -1, lang).map(row => row.id), [2, 1, 0]);
    });
}
