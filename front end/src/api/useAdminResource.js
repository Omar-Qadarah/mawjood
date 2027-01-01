import { pageSizePreference } from '../components/pageSizePreference.js';
import useLiveRead from '../hooks/useLiveRead.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { request } from '../services/laravel.js';

const firstPages = new Map([
    ['medicines', ['medicines', undefined, 'table']],
    ['audit', ['activity-log', 'activity']],
    ['insurance', ['insurance-companies', 'insurance']],
    ['customers', ['customers']],
    ['pharmacies', ['pharmacies']],
    ['reservations', ['reservations']],
    ['today', ['reservations', undefined, 'week']],
]);

// Only an exact query match may consume this navigation's authenticated request.
export function startAdminTable(section) {
    const page = firstPages.get(section);
    if (!page) return null;
    const [resource, list = resource, view] = page;
    const path = '/admin/' + resource;
    const query = { view, page: 1, per_page: pageSizePreference('admin.' + list).read() };
    const controller = new AbortController();
    const key = JSON.stringify([path, query, 0]);
    const response = request(path, { query, signal: controller.signal });
    response.catch(() => {}); // Navigation may be abandoned before mount.
    return { key, controller, response };
}

export function useAdminTableNavigation(firstTable) {
    const local = useRef(null);
    const pending = firstTable ?? local;
    useEffect(() => () => pending.current?.controller.abort(), [pending]);

    function start(section) {
        pending.current?.controller.abort();
        pending.current = startAdminTable(section);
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
