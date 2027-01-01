import useLiveRead from '../../hooks/useLiveRead.js';
import { useEffect, useMemo, useState } from 'react';
import { dashboardQuery, getAdminSummary } from '../../services/dashboard.js';

// A fresh observation time alone does not change any displayed metric.
function visibleSummary(data) {
    return JSON.stringify(data, (key, value) => key === 'as_of' ? undefined : value);
}

export default function useAdminDashboard(governorate, { period, from, to }, revision, takeDashboard) {
    const query = useMemo(() => from ? { governorate: governorate || undefined, from, to } : dashboardQuery(governorate, period), [governorate, period, from, to, revision]);
    const [result, setResult] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        const first = takeDashboard?.(query, controller.signal);
        (first ?? getAdminSummary(query, controller.signal))
            .then(data => { if (!controller.signal.aborted) setResult({ query, period, data }); })
            .catch(error => {
                if (controller.signal.aborted) return;
                setResult(previous => ({
                    ...([401, 403, 419].includes(error.status) ? null : previous),
                    query, error,
                }));
            });
        return () => controller.abort();
    }, [query, takeDashboard]);

    useLiveRead('dashboard', result?.query === query, query,
        signal => getAdminSummary(query, signal), data => {
            if (result.error || visibleSummary(data) !== visibleSummary(result.data)) setResult({ query, period, data });
        });

    if (result?.query === query) return result;
    // Keep the last successful snapshot mounted while the new filters load.
    return result?.data ? { data: result.data, period: result.period, refreshing: true } : { loading: true };
}
