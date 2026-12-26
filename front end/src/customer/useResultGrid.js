import useCardMotion from './useCardMotion';
import { useLayoutEffect, useRef } from 'react';

export default function useResultGrid({ results, compactGrid, refreshing, profile, directory }) {
    const gridRef = useRef(null);
    useCardMotion(gridRef, results);
    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (compactGrid || !grid || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(entries => {
            for (const entry of entries) {
                const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight;
                entry.target.style.setProperty('--offer-height', Math.ceil(height));
            }
            grid.classList.add('is-measured');
        });
        for (const card of grid.children) observer.observe(card, { box: 'border-box' });
        return () => {
            observer.disconnect();
            grid.classList.remove('is-measured');
        };
    }, [results, refreshing, profile, directory, compactGrid]);

    return gridRef;
}
