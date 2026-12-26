import { pageSizePreference } from '../components/pageSizePreference.js';
import useLiveRead from '../hooks/useLiveRead.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { request } from '../services/laravel.js';

const firstPages = new Map([
    ['medicines', ['/admin/medicines', { view: 'table', page: 1 }]],
    ['audit', ['/admin/activity-log', { page: 1 }]],
]);

// Start only on navigation. The matching table takes ownership of this one request.
export function useAdminTableNavigation() {
    const pending = useRef(null);
    useEffect(() => () => pending.current?.controller.abort(), []);

    function start(section) {
        pending.current?.controller.abort();
        pending.current = null;
        const page = firstPages.get(section);
        if (!page) return;
        const [path, defaults] = page;
        const list = section === 'audit' ? 'admin.activity' : 'admin.medicines';
        const query = { ...defaults, per_page: pageSizePreference(list).read() };
        const controller = new AbortController();
        const key = JSON.stringify([path, query, 0]);
        const response = request(path, { query, signal: controller.signal });
        response.catch(() => {}); // Navigation may be abandoned before mount.
        pending.current = { key, controller, response };
    }
    return { pending, start };
}

export function useAdminResource(path, query, revision, pending) {
    const [result, setResult] = useState(null);
    const key = path !== null ? JSON.stringify([path, query, revision]) : null;

    useLayoutEffect(() => {
        if (path === null) return;
        const initial = pending?.current;
        if (pending) pending.current = null;
        if (initial && initial.key !== key) initial.controller.abort();
        const match = initial?.key === key && !initial.controller.signal.aborted ? initial : null;
        const controller = match?.controller ?? new AbortController();
        const signal = controller.signal;
        (match?.response ?? request(path, { query, signal }))
            .then(data => { if (!signal.aborted) setResult({ key, data }); })
            .catch(error => { if (!signal.aborted) setResult({ key, error }); });
        return () => controller.abort();
    }, [key, path, query, pending]);

    useLiveRead('reservations', path?.startsWith('/admin/reservations') && result?.key === key, key,
        signal => request(path, { query, signal }), data => setResult({ key, data }));

    return !key ? {} : key === result?.key ? result : { loading: true };
}
