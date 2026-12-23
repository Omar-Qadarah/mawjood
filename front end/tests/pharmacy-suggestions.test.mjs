import assert from 'node:assert/strict';
import test from 'node:test';
import { medicineMatches } from '../src/customer/medicineMatches.js';
import { loadRecent, storeRecent, clearRecent, pharmacyKey } from '../src/customer/recentSearches.js';

const list = [{ ar: 'صيدلية النرجس', en: 'Al Narjes Pharmacy', aliases: ['Amman', 'عمّان', 'Khalda'] }];

test('pharmacy names, Arabic spelling variants, areas and corrections', () => {
    for (const term of ['صيدليه', 'النرجس', 'عمان', 'Khalda']) {
        assert.equal(medicineMatches(list, term, 'en')[0].term, list[0].en);
    }
    for (const term of ['Narjse', 'النرجسز']) {
        assert.equal(medicineMatches(list, term, 'ar')[0].rank, 2);
    }
});

test('pharmacy history is independent of medicine history and account scoped', t => {
    const records = new Map();
    globalThis.window = { mawjood: { settings: { accountId: 1 } } };
    globalThis.sessionStorage = {
        setItem: (key, value) => records.set(key, value),
        getItem: key => records.get(key),
        removeItem: key => records.delete(key),
    };
    t.after(() => { delete globalThis.window; delete globalThis.sessionStorage; });
    storeRecent(['Panadol']);
    storeRecent(['Narjes'], pharmacyKey);
    assert.deepEqual(loadRecent(pharmacyKey), ['Narjes']);
    clearRecent(pharmacyKey);
    assert.deepEqual(loadRecent(), ['Panadol']);
    storeRecent(['Narjes'], pharmacyKey);
    window.mawjood.settings.accountId = 2;
    assert.deepEqual(loadRecent(pharmacyKey), []);
});
