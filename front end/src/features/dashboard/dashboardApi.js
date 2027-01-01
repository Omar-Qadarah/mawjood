import useLiveRead from '../../hooks/useLiveRead.js';
import { useEffect, useState } from 'react';
import { getOwnerOverview } from '../../services/dashboard.js';

export default function useDashboardApi(live, pharmacies, activePharmacy, sitesLoading, revision, { period, from, to }) {
    const ready = !sitesLoading && pharmacies.length > 0;
    const enabled = live && (ready || (sitesLoading && !activePharmacy));
    const dateQuery = from ? { from, to } : { period: period === 'all' ? 'all' : 14 };
    const key = JSON.stringify([activePharmacy, revision, dateQuery]);
    const [response, setResponse] = useState(null);
    function load(signal) {
        const scope = activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 };
        return getOwnerOverview({ ...scope, dashboard: 1, ...dateQuery }, signal)
            .then(({ data, dashboard }) => {
                if (!activePharmacy && Array.isArray(data)) return data;
                if (activePharmacy && dashboard) return [{ id: pharmacies[0].id, dashboard }];
                throw new Error('Dashboard data unavailable');
            });
    }

    useLiveRead('dashboard', enabled && ready && response?.key === key, key,
        load, rows => setResponse({ key, rows }));

    useEffect(() => {
        if (!enabled) return;
        const controller = new AbortController();
        load(controller.signal)
            .then(rows => { if (!controller.signal.aborted) setResponse({ key, rows }); })
            .catch(error => { if (!controller.signal.aborted) setResponse({ key, error }); });
        return () => controller.abort();
    }, [enabled, key]);

    if (!live || !ready) return {};
    return response?.key === key ? response : { loading: true };
}
