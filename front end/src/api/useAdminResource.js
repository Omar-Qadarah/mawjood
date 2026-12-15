import useLiveRead from '../hooks/useLiveRead.js';
import { useEffect, useState } from 'react';
import { request } from '../services/laravel.js';

export function useAdminResource(path, query, revision) {
    const [result, setResult] = useState(null);
    const key = path !== null ? JSON.stringify([path, query, revision]) : null;

    useEffect(() => {
        if (path === null) return;
        const controller = new AbortController();
        const signal = controller.signal;
        request(path, { query, signal })
            .then(data => { if (!signal.aborted) setResult({ key, data }); })
            .catch(error => { if (!signal.aborted) setResult({ key, error }); });
        return () => controller.abort();
    }, [key, path, query]);

    useLiveRead('reservations', path?.startsWith('/admin/reservations') && result?.key === key, key,
        signal => request(path, { query, signal }), data => setResult({ key, data }));

    return !key ? {} : key === result?.key ? result : { loading: true };
}
