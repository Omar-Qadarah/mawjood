import { useCallback, useLayoutEffect, useRef } from 'react';

export const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;

// The selected record lives in the URL. Keep the list position and focus local.
export default function useAdminRowDetails({ id, snapshot, updateFilters, resetSearch, setExpandedId, fallback, trigger }) {
    const rowButtons = useRef(new Map());
    const closingRow = useRef(null);
    const mobileScroll = useRef(0);

    const rowRef = useCallback(rowId => element => {
        if (element) rowButtons.current.set(rowId, element);
        else rowButtons.current.delete(rowId);
    }, []);

    const openRow = useCallback((rowId, filters = {}) => {
        resetSearch();
        setExpandedId(0);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, ...filters, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }, [resetSearch, setExpandedId, snapshot, updateFilters]);

    function closeDetail() {
        closingRow.current = id;
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
    }

    // Wait for navigation to reveal the list before restoring keyboard focus.
    useLayoutEffect(() => {
        if (id || closingRow.current === null) return;
        const row = rowButtons.current.get(closingRow.current);
        closingRow.current = null;
        if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
        const target = trigger?.current?.isConnected ? trigger.current : row;
        (target ?? fallback?.current)?.focus({ preventScroll: true });
    }, [id, fallback, trigger]);

    return { openRow, closeDetail, rowRef };
}
