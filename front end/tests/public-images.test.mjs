import assert from 'node:assert/strict';
import test from 'node:test';
import { localPreview } from '../src/customer/directoryImage.js';
import { publicImageUrl } from '../src/customer/publicImageUrl.js';

test('local directory thumbnails respect density, source version and origin', () => {
    const host = 'http://127.0.0.1:8000';
    const src = '/pharmacies/2/photos/cover?v=123456abcdef';
    const variants = { 480: 'a'.repeat(32), 960: 'b'.repeat(32) };
    const pack = '/api/v1/medicines/catalog/7/package-photo?v=123456abcdef';
    const images = { [pack]: variants, [src]: variants, '/prescriptions/1': variants };
    assert.equal(localPreview(src + '&preview=1', 480, images, host, 1), 'http://127.0.0.1/mawjood-directory/' + variants[480] + '.webp');
    assert.equal(localPreview(src, 480, images, host, 2), 'http://127.0.0.1/mawjood-directory/' + variants[960] + '.webp');
    assert.equal(localPreview(pack + '&preview=1', 480, images, host, 1), 'http://127.0.0.1/mawjood-directory/' + variants[480] + '.webp');
    assert.equal(localPreview(pack.replace('123', '456'), 480, images, host, 1), null);
    for (const other of ['/prescriptions/1', src + '0', 'https://other.test' + src]) {
        assert.equal(localPreview(other, 480, images, host, 1), null);
    }
    assert.equal(localPreview(src, 480, images, 'https://mawjood.test', 1), null);
    assert.equal(localPreview(src, 480, null, host, 1), null);
});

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
