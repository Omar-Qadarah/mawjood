import { useLiveStock } from '../hooks/useLiveRead.js';

export default function useLiveResults({ profile, directory, awaitingSearch, loading, resultsAvailable, results, mapKey, page,
    perPage, mapVisible, fetchResults, setPage, currentMap, setMapData, setResults }) {
    useLiveStock(!profile && !directory && !awaitingSearch && !loading && resultsAvailable && !!results,
        JSON.stringify([mapKey, page, perPage, mapVisible]), signal => {
            const query = new URLSearchParams(mapKey);
            query.set('page', page);
            query.set('per_page', perPage);
            if (mapVisible) query.set('include_map', '1');
            return fetchResults(query, signal);
        }, response => {
            if (page > response.meta.last_page) return setPage(response.meta.last_page);
            if (Array.isArray(response.map_points) && JSON.stringify(response.map_points) !== JSON.stringify(currentMap?.points)) {
                setMapData({ key: mapKey, points: response.map_points });
            }
            if (JSON.stringify(results) !== JSON.stringify(response)) setResults(response);
        });
}
