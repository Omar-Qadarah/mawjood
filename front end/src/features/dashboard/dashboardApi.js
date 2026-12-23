import useLiveRead from '../../hooks/useLiveRead.js';
import { useEffect, useState } from 'react';
import { getOwnerOverview } from '../../services/dashboard.js';

export default function useDashboardApi(live, pharmacies, activePharmacy, ready, revision, { period, from, to }) {
    const ids = pharmacies.filter(site => !activePharmacy || String(site.id) === String(activePharmacy)).map(site => site.id);
    const dateQuery = from ? { from, to } : { period: period === 'all' ? 'all' : 14 };
    const key = JSON.stringify([ids, revision, dateQuery]);
    const [response, setResponse] = useState(null);
    function load(signal) {
        const scope = activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 };
        return getOwnerOverview({ ...scope, dashboard: 1, ...dateQuery }, signal)
            .then(({ data, dashboard }) => {
                if (!activePharmacy && Array.isArray(data)) return data;
                if (activePharmacy && dashboard) return [{ id: ids[0], dashboard }];
                throw new Error('Dashboard data unavailable');
            });
    }

    useLiveRead('dashboard', live && ready && ids.length > 0 && response?.key === key, key,
        load, rows => setResponse({ key, rows }));

    useEffect(() => {
        if (!live || !ready || !ids.length) return;
        const controller = new AbortController();
        load(controller.signal)
            .then(rows => { if (!controller.signal.aborted) setResponse({ key, rows }); })
            .catch(error => { if (!controller.signal.aborted) setResponse({ key, error }); });
        return () => controller.abort();
    }, [live, ready, key]);

    if (!live || !ids.length) return {};
    return response?.key === key ? response : { loading: true };
}
