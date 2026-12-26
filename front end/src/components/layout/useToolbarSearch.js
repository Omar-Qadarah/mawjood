import { request } from '../../services/laravel.js';
import { useEffect, useState } from 'react';

export default function useToolbarSearch({ searchEndpoint }) {
    const [query, setQuery] = useState('');
    const [remote, setRemote] = useState(null);
    const [revision, setRevision] = useState(0);
    const term = query.trim();
    const currentResults = term && remote?.term === term && remote?.revision === revision ? remote : null;
    const busy = Boolean(searchEndpoint && term && !currentResults);
    useEffect(() => {
        if (!searchEndpoint || !term) return;
        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const { data } = await request(searchEndpoint, { query: { q: term }, signal: controller.signal });
                if (!controller.signal.aborted) setRemote({ term, revision, data });
            } catch {
                if (!controller.signal.aborted) setRemote({ term, revision, error: true });
            }
        }, 220);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [searchEndpoint, term, revision]);

    return { setQuery, term, setRemote, query, busy, currentResults, setRevision };
}
