import assert from 'node:assert/strict';
import test from 'node:test';
import { loadRecent, storeRecent, withSearch } from '../src/customer/recentSearches.js';

test('recents keep five distinct submitted terms and promote repeat searches', () => {
    const terms = ['one', 'two', 'three', 'four', 'five', 'six', ' TWO ', '  '].reduce(withSearch, []);
    assert.deepEqual(terms, ['TWO', 'six', 'five', 'four', 'three']);
    assert.deepEqual(withSearch(terms, 'دوا   جديد'), ['دوا جديد', 'TWO', 'six', 'five', 'four']);
});

test('recent medicine searches are isolated by account and optional storage', t => {
    let record;
    t.after(() => {
        delete globalThis.window;
        delete globalThis.sessionStorage;
    });
    globalThis.window = { mawjood: { settings: { accountId: '1' } } };
    globalThis.sessionStorage = {
        setItem(key, value) { record = value; },
        getItem() { return record; },
        removeItem() { record = null; },
    };
    storeRecent(['first']);
    assert.deepEqual(loadRecent(), ['first']);
    window.mawjood.settings.accountId = '2';
    assert.deepEqual(loadRecent(), []);
    assert.equal(record, null);
    record = 'broken JSON';
    assert.deepEqual(loadRecent(), []);
    delete globalThis.sessionStorage;
    storeRecent(['second']);
    assert.deepEqual(loadRecent(), []);
});
