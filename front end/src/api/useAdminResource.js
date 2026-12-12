import { useEffect, useState } from 'react';
import { request } from '../../resources/js/services/laravel.js';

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

    return !key ? {} : key === result?.key ? result : { loading: true };
}
