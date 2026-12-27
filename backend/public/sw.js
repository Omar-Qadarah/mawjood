const version = new URL(self.location.href).searchParams.get('v') || '1';
let writes = 0;
const prefix = 'mawjood-public-';
const name = prefix + version;
const offline = '/pwa/offline.html';
const icon = '/pwa/icon-192.png';

self.addEventListener('install', event => {
    event.waitUntil(caches.open(name).then(cache => cache.addAll([offline, icon])));
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) {
            if (key.startsWith(prefix) && key !== name) await caches.delete(key);
        }
        await self.clients.claim();
    })());
});

self.addEventListener('message', event => {
    if (event.data === 'activate-update') event.waitUntil(self.skipWaiting());
});

// Cache only fingerprinted assets. Never persist HTML from Laravel or API responses.
self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;
    if (request.mode === 'navigate') {
        if (/^\/(api|sanctum|storage|build|files|images)(\/|$)/.test(url.pathname) || /receipt|document|download/.test(url.pathname)) return;
        event.respondWith(fetch(request).catch(async () =>
            (await caches.match(offline, {cacheName:name})) || Response.error()));
        return;
    }
    if (url.search || request.headers.has('range') || (url.pathname !== icon &&
        !/^\/build\/assets\/[\w.-]+-[\w-]{8,}\.(js|css|woff2)$/.test(url.pathname))) return;
    const response = (async () => {
        const cached = await caches.match(request, {cacheName:name}).catch(() => null);
        if (cached) return { result:cached };
        const result = await fetch(request);
        if (!result.ok || result.redirected || !/javascript|text\/css|woff2/.test(result.headers.get('content-type')) ||
            /private|no-store/i.test(result.headers.get('cache-control'))) return { result };
        return { result, copy:result.clone() };
    })();
    event.respondWith(response.then(value => value.result));
    event.waitUntil(response.then(async ({copy}) => {
        if (!copy) return;
        const cache = await caches.open(name);
        await cache.put(request, copy);
        if (++writes % 16 === 0 || writes === 1) {
            const assets = (await cache.keys()).filter(key => key.url.includes('/build/assets/'));
            await Promise.all(assets.slice(0, Math.max(0, assets.length - 64)).map(key => cache.delete(key)));
        }
    }).catch(() => {}));
});

self.addEventListener('push', event => {
    let data = {};
    try { data = event.data.json(); } catch {}
    if (!data || typeof data !== 'object') return;
    const ar = data.language !== 'en';
    const id = Number.isSafeInteger(data.id) && data.id > 0 ? data.id : null;
    const review = data.type === 'pharmacy-review';
    const path = review ? '/admin?section=requests' : data.owner === true ? '/owner?view=reservations' : '/my-reservations';
    const target = new URL(path, self.location.origin);
    if (id) target.searchParams.set(review ? 'id' : 'reservation', id);
    target.searchParams.set('lang', ar ? 'ar' : 'en');
    event.waitUntil(self.registration.showNotification(ar ? 'موجود' : 'Mawjood', {
        body: review ? (ar ? 'طلب مراجعة صيدلية جديد' : 'New pharmacy review request')
            : (ar ? 'لديك تحديث في الحجوزات' : 'You have a reservation update'),
        icon, tag:(review ? 'review-' : 'booking-') + (id || 'updates'), data:target.href, dir:ar ? 'rtl' : 'ltr',
    }));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const url = new URL(event.notification.data || '/', self.location.origin);
    if (url.origin !== self.location.origin) return;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type:'window', includeUncontrolled:true });
        const same = windows.find(client => client.url === url.href);
        if (same) return same.focus();
        return self.clients.openWindow(url.href);
    })());
});
