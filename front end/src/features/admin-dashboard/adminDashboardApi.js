import useLiveRead from '../../hooks/useLiveRead.js';
import { useEffect, useMemo, useState } from 'react';
import { request } from '../../services/laravel.js';
import { dashboardQuery } from './dashboardConfig.js';

// A fresh observation time alone does not change any displayed metric.
function visibleSummary(data) {
    return JSON.stringify(data, (key, value) => key === 'as_of' ? undefined : value);
}

export default function useAdminDashboard(governorate, { period, from, to }, revision) {
    const query = useMemo(() => from ? { governorate: governorate || undefined, from, to } : dashboardQuery(governorate, period), [governorate, period, from, to, revision]);
    const [result, setResult] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        request('/admin/dashboard/summary', { query, signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setResult({ query, data }); })
            .catch(error => { if (!controller.signal.aborted) setResult({ query, error }); });
        return () => controller.abort();
    }, [query]);

    useLiveRead('dashboard', result?.query === query, query,
        signal => request('/admin/dashboard/summary', { query, signal }), data => {
            if (visibleSummary(data) !== visibleSummary(result.data)) setResult({ query, data });
        });

    return result?.query === query ? result : { loading: true };
}
