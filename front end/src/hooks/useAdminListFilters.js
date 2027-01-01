import { useCallback, useEffect, useRef, useState } from 'react';

export function positiveInt(raw, fallback = 0) {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

// Keep the draft local while the URL holds the committed filters.
export default function useAdminListFilters({ savedSearch, snapshot, page, pages, preference, rows, updateFilters, setExpandedId }) {
    const [search, setSearch] = useState(savedSearch);
    const [previousPages, setPreviousPages] = useState(1);
    const searchTimer = useRef(null);

    const resetSearch = useCallback(() => {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
    }, [savedSearch]);

    useEffect(() => {
        resetSearch();
        return () => clearTimeout(searchTimer.current);
    }, [resetSearch]);

    useEffect(() => {
        if (!pages) return;
        setPreviousPages(pages);
        if (page > pages) updateFilters({ ...snapshot.current, page: pages > 1 ? pages : '' }, true);
    }, [pages, page, snapshot, updateFilters]);

    function change(patch) {
        clearTimeout(searchTimer.current);
        setExpandedId(0);
        if (rows?.current) rows.current.scrollTop = 0;
        updateFilters({ ...snapshot.current, search: search.trim(), page: '', id: '', ...patch }, true);
    }

    function typeSearch(value) {
        setSearch(value);
        clearTimeout(searchTimer.current);
        const term = value.trim();
        if (term !== savedSearch) searchTimer.current = setTimeout(() => change({ search: term }), 220);
    }

    function clearFilters(filters) {
        setSearch('');
        change({ ...filters, search: '' });
    }

    function changeTable({ page, size, sort, order }) {
        const patch = { page: page > 1 ? page : '' };
        if (size) patch.per_page = preference.save(size);
        if (sort) {
            patch.sort = order ? sort : '';
            patch.direction = order > 0 ? 'asc' : order < 0 ? 'desc' : '';
        }
        change(patch);
    }

    const pageCount = pages ?? Math.max(page, previousPages);
    return { search, clearFilters, resetSearch, typeSearch, change, changeTable, pageCount };
}
