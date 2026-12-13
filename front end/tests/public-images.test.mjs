import assert from 'node:assert/strict';
import test from 'node:test';
import { publicImageUrl } from '../src/customer/publicImageUrl.js';

const origin = 'https://mawjood.test';
const photo = '/api/v1/customer/governorates/Amman/photo';
const config = { cloud: 'demo', images: { [photo]: 'cities/amman' } };

test('disabled or unmapped images stay local', () => {
    assert.equal(publicImageUrl(photo, 480, null, origin), null);
    assert.equal(publicImageUrl('/pharmacies/1/photos/profile', 480, config, origin), null);
});

test('only the mapped public ID is delivered for a preview', () => {
    assert.equal(publicImageUrl(origin + photo + '?preview=1', 480, config, origin),
        'https://res.cloudinary.com/demo/image/upload/c_limit,w_480,f_auto,q_auto/cities/amman');
});

test('versioned photos require an exact match even for previews', () => {
    const path = '/pharmacies/1/photos/cover?v=123456abcdef';
    const settings = { ...config, images: { [path]: 'pharmacies/cover' } };
    assert.match(publicImageUrl(path + '&preview=1', 800, settings, origin), /\/pharmacies\/cover$/);
    assert.equal(publicImageUrl(path + '0', 800, settings, origin), null);
    assert.equal(publicImageUrl(path.replace('123', '456'), 800, settings, origin), null);
});

test('private, external, illustrative and malformed mappings are excluded', () => {
    for (const path of ['/prescriptions/1', 'https://other.test' + photo, photo + '?illustration=1']) {
        const images = { ...config.images, [path]: 'photos/demo' };
        assert.equal(publicImageUrl(path, 640, { ...config, images }, origin), null);
    }
    assert.equal(publicImageUrl(photo, 640, { ...config, images: { [photo]: '../other' } }, origin), null);
});
