import { useEffect, useState } from 'react';
import { getOwnerOverview } from '../../../resources/js/services/dashboard.js';

export default function useDashboardApi(live, pharmacies, activePharmacy, ready, revision) {
    const ids = pharmacies.filter(site => !activePharmacy || String(site.id) === String(activePharmacy)).map(site => site.id);
    const key = JSON.stringify([ids, revision]);
    const [response, setResponse] = useState(null);
    useEffect(() => {
        if (!live || !ready || !ids.length) return;
        const controller = new AbortController();
        const scope = activePharmacy ? { pharmacy_id: activePharmacy } : { all_owned: 1 };
        getOwnerOverview({ ...scope, dashboard: 1 }, controller.signal)
            .then(({ data, dashboard }) => {
                if (!activePharmacy && Array.isArray(data)) return data;
                if (activePharmacy && dashboard) return [{ id: ids[0], dashboard }];
                throw new Error('Dashboard data unavailable');
            })
            .then(rows => { if (!controller.signal.aborted) setResponse({ key, rows }); })
            .catch(error => { if (!controller.signal.aborted) setResponse({ key, error }); });
        return () => controller.abort();
    }, [live, ready, key]);

    if (!live || !ids.length) return {};
    return response?.key === key ? response : { loading: true };
}
