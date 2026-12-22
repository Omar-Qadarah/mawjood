import { useLayoutEffect, useRef } from 'react';

// Compare only the leading visible cards. Loading placeholders replace the grid between queries.
export default function useCardMotion(grid, revision, group = '') {
    const previous = useRef(null);
    useLayoutEffect(() => {
        const root = grid.current;
        if (!root) return;
        if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            previous.current = null;
            return;
        }
        const frame = requestAnimationFrame(() => {
            const before = previous.current;
            const positions = new Map();
            const moves = [];
            for (const node of root.children) {
                if (positions.size >= 16) break;
                const key = node.dataset.offerId;
                if (!key) continue;
                const bounds = node.getBoundingClientRect();
                if (bounds.top > innerHeight) break;
                if (bounds.bottom < 0) continue;
                const { offsetLeft: x, offsetTop: y } = node;
                positions.set(key, { x, y });
                const old = before?.group === group && before.positions.get(key);
                if (!old || (old.x === x && old.y === y)) continue;
                const dy = Math.max(-40, Math.min(40, old.y - y));
                const dx = Math.max(-40, Math.min(40, old.x - x));
                moves.push({ node, dx, dy });
            }
            previous.current = { group, positions };
            if (before && before.group !== group) {
                root.animate([{ opacity: .4, translate: '0 6px' }, { opacity: 1, translate: '0 0' }],
                    { id: 'favorites-switch', duration: 180, easing: 'ease-out' });
            }
            for (const { node, dx, dy } of moves) {
                for (const animation of node.getAnimations()) {
                    if (animation.animationName === 'offer-arrive' || animation.id === 'card-shift') animation.cancel();
                }
                node.animate([{ translate: dx + 'px ' + dy + 'px', opacity: .65 }, { translate: '0 0', opacity: 1 }],
                    { id: 'card-shift', duration: 205, easing: 'ease-out' });
            }
        });
        return () => cancelAnimationFrame(frame);
    }, [grid, revision, group]);
}
