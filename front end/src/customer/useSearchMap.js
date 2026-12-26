import { useEffect, useState } from 'react';

function MapLoadFailure({ onUnavailable }) {
    useEffect(onUnavailable, [onUnavailable]);
    return null;
}

const loadSearchMap = () => import('./MedicineSearchMap');

export default function useSearchMap({ profile, directory, mapVisible, setMapDrawFailed, mapKey, resultsAvailable, noMapMatches,
    mapData, fetchResults, setMapData }) {
    const [MedicineSearchMap, setSearchMap] = useState(null);
    useEffect(() => {
        if (profile || directory || !mapVisible || MedicineSearchMap) return;
        let cancelled = false;
        loadSearchMap().then(module => {
            if (!cancelled) setSearchMap(() => module.default);
        }).catch(() => {
            if (!cancelled) setSearchMap(() => MapLoadFailure);
        });
        import('../components/auth/customerTourPainter').then(({ loadTourGeometry }) => loadTourGeometry()).catch(() => {});
        return () => { cancelled = true; };
    }, [profile, directory, mapVisible, MedicineSearchMap]);

    useEffect(() => {
        setMapDrawFailed(false);
    }, [mapKey, mapVisible]);

    useEffect(() => {
        if (profile || directory || !mapVisible || !resultsAvailable || noMapMatches || mapData?.key === mapKey) return;
        const controller = new AbortController();
        const query = new URLSearchParams(mapKey);
        query.set('map_only', '1');
        fetchResults(query, controller.signal).then(({ map_points }) => {
            if (!controller.signal.aborted) setMapData({ key: mapKey, points: map_points });
        }).catch(() => {
            if (!controller.signal.aborted) setMapData({ key: mapKey, failed: true });
        });
        return () => controller.abort();
    }, [profile, directory, mapVisible, resultsAvailable, noMapMatches, mapKey, mapData]);

    return MedicineSearchMap;
}
