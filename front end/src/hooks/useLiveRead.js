import { useEffect, useEffectEvent } from 'react';
import { laravelSettings, request } from '../services/laravel.js';

const readers = new Set();
let timer, pending;
let delay = 4000;

// The version request is shared. Only visible, active bookings need shorter checks.
function interval() {
    return delay === 4000 && [...readers].some(reader => reader.activeBooking) ? 2200 : delay;
}

function schedule(ms, bootstrap = false) {
    clearTimeout(timer);
    if (readers.size && !document.hidden && navigator.onLine && !pending) {
        timer = setTimeout(check, ms, bootstrap);
    }
}

async function check(bootstrap) {
    if (pending || document.hidden || !navigator.onLine || document.querySelector('[data-session-lock][open]')) return;
    const controller = new AbortController();
    pending = controller;
    try {
        const { account, versions } = await request('/live-updates', { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (String(account) !== String(laravelSettings.accountId)) {
            window.location.reload();
            return;
        }
        delay = 4000;
        for (const reader of readers) reader.refresh(versions[reader.topic], bootstrap);
    } catch {
        if (!controller.signal.aborted) delay = Math.min(60000, delay * 2);
    } finally {
        if (pending === controller) {
            pending = null;
            schedule(interval());
        }
    }
}

function resume() {
    schedule(100);
}

// Public pages have no account or private version feed. Repeat only the
// current stock query, without replaying the search form or smart search.
export function useLiveStock(enabled, key, read, apply) {
    const load = useEffectEvent(read);
    const commit = useEffectEvent(apply);
    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        const { signal } = controller;
        let timeout, running = false, delay = 15000;
        function schedule(ms) {
            clearTimeout(timeout);
            if (!signal.aborted && !running && !document.hidden && navigator.onLine) timeout = setTimeout(update, ms);
        }
        async function update() {
            running = true;
            try {
                const result = await load(signal);
                if (!signal.aborted) commit(result);
                delay = 15000;
            } catch {
                delay = Math.min(60000, delay * 2);
            } finally {
                running = false;
                schedule(delay);
            }
        }
        const resume = () => schedule(100);
        document.addEventListener('visibilitychange', resume);
        window.addEventListener('online', resume);
        schedule(delay);
        return () => {
            controller.abort();
            clearTimeout(timeout);
            document.removeEventListener('visibilitychange', resume);
            window.removeEventListener('online', resume);
        };
    }, [enabled, key]);
}

// One version check per visible tab. Each reader owns its abortable GET and
// acknowledges a version only after that query has successfully completed.
export default function useLiveRead(topic, enabled, key, read, apply, activeBooking = false) {
    const load = useEffectEvent(read);
    const commit = useEffectEvent(apply);
    useEffect(() => {
        if (!topic || !enabled || !laravelSettings.accountId) return;
        const started = Date.now();
        let current, version, refreshed = 0, retryAt = 0, backoff = 2000;
        const reader = {
            topic, activeBooking,
            async refresh(next, bootstrap) {
                if (current || Date.now() < retryAt) return;
                // A version-only subscriber is already loading its initial page.
                if (!refreshed && Date.now() - started < 2000 && (!read || bootstrap)) {
                    // Leave freshly fetched data alone during a table's initial
                    // version probe. The next normal poll still checks for changes.
                    if (read) return;
                    version = next;
                    refreshed = Date.now();
                    return;
                }
                if (version === next && (!read || Date.now() - refreshed < 60000)) return;
                current = new AbortController();
                try {
                    const data = read ? await load(current.signal) : null;
                    if (current.signal.aborted) return;
                    commit(data);
                    version = next;
                    refreshed = Date.now();
                    backoff = 2000;
                } catch {
                    backoff = Math.min(60000, backoff * 2);
                    retryAt = Date.now() + backoff;
                } finally {
                    current = null;
                }
            },
        };
        readers.add(reader);
        if (readers.size === 1) {
            document.addEventListener('visibilitychange', resume);
            window.addEventListener('online', resume);
            window.addEventListener('focus', resume);
            window.addEventListener('mawjood:restored', resume);
            schedule(interval());
        } else if (activeBooking && delay === 4000) {
            schedule(interval());
        }
        if (!read) schedule(0, true);
        return () => {
            current?.abort();
            readers.delete(reader);
            if (!readers.size) {
                document.removeEventListener('visibilitychange', resume);
                window.removeEventListener('online', resume);
                window.removeEventListener('focus', resume);
                window.removeEventListener('mawjood:restored', resume);
                clearTimeout(timer);
                pending?.abort();
                pending = null;
                delay = 4000;
            }
        };
    }, [topic, enabled, key, activeBooking]);
}
