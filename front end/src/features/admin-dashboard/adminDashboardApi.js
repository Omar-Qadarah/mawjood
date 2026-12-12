import { useEffect, useMemo, useState } from 'react';
import { request } from '../../../resources/js/services/laravel.js';
import { dashboardQuery } from './dashboardConfig.js';

export default function useAdminDashboard(governorate, period, revision) {
    const query = useMemo(() => dashboardQuery(governorate, period), [governorate, period, revision]);
    const [result, setResult] = useState(null);
    useEffect(() => {
        const controller = new AbortController();
        request('/admin/dashboard/summary', { query, signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setResult({ query, data }); })
            .catch(error => { if (!controller.signal.aborted) setResult({ query, error }); });
        return () => controller.abort();
    }, [query]);

    return result?.query === query ? result : { loading: true };
}
