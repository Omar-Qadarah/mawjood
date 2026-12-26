import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export default function useSearchLayout({ profile, mapOpen, besideResults, setDesktop, setMapOpen }) {
    const controlsRef = useRef(null);
    const resultsBodyRef = useRef(null);
    const resultsListRef = useRef(null);
    const [controlHeight, setControlHeight] = useState(114);
    const searchInput = useRef(null);
    const mapTrigger = useRef(null);
    const resultsReturn = useRef(null);

    useEffect(() => {
        if (!profile && window.location.hash === '#medicine-query') searchInput.current?.focus({ preventScroll: true });
    }, [profile]);

    useLayoutEffect(() => {
        if (profile) window.scrollTo({ top: 0, behavior: 'instant' });
    }, [profile]);

    useLayoutEffect(() => {
        const saved = resultsReturn.current;
        if (!saved) return;
        if (mapOpen) {
            mapTrigger.current?.focus({ preventScroll: true });
            mapTrigger.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
            return;
        }
        resultsReturn.current = null;
        mapTrigger.current?.focus({ preventScroll: true });
        window.scrollTo({ top: saved.top, behavior: 'instant' });
    }, [mapOpen]);

    useEffect(() => {
        if (!controlsRef.current || profile) return;
        const resize = new ResizeObserver(([entry]) => setControlHeight(Math.round(entry.target.getBoundingClientRect().height)));
        resize.observe(controlsRef.current);
        return () => resize.disconnect();
    }, [profile]);

    useEffect(() => {
        const body = resultsBodyRef.current;
        const list = resultsListRef.current;
        if (!besideResults || !body || !list) return;
        const resize = new ResizeObserver(() => body.style.setProperty('--reference-list-height', Math.max(160, list.offsetHeight) + 'px'));
        resize.observe(list);
        return () => {
            resize.disconnect();
            body.style.removeProperty('--reference-list-height');
        };
    }, [besideResults, profile]);

    useEffect(() => {
        const viewport = matchMedia('(min-width: 731px)');
        const resize = () => { setDesktop(viewport.matches); if (viewport.matches) setMapOpen(false); };
        viewport.addEventListener('change', resize);
        return () => viewport.removeEventListener('change', resize);
    }, []);

    return { searchInput, resultsReturn, mapTrigger, controlsRef, controlHeight, resultsBodyRef, resultsListRef };
}
