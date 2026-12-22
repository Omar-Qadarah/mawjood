import { useLayoutEffect, useRef } from 'react';

export default function useRowMotion(container, items, scope, start = 0) {
    const previous = useRef(null);
    useLayoutEffect(() => {
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        function stop() {
            if (!motion.matches) return;
            previous.current = null;
            for (const animation of container.current?.getAnimations({ subtree: true }) ?? []) {
                if (animation.id.startsWith('row-') || animation.id === 'status-change') animation.cancel();
            }
        }
        motion.addEventListener('change', stop);
        return () => motion.removeEventListener('change', stop);
    }, [container]);

    useLayoutEffect(() => {
        const list = container.current;
        if (!list || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            previous.current = null;
            return;
        }
        if (!items) return;
        const before = previous.current?.scope === scope ? previous.current.rows : null;
        const rows = new Map();
        const nodes = new Map();
        for (let i = 0; i < list.children.length && i + start < items.length; i++) {
            const row = list.children[i];
            const item = items[i + start];
            const id = item.id ?? item.key ?? row;
            const badge = row.querySelector('.owner-portal-badge[data-status], .admin-review-badge[data-status]');
            rows.set(id, { badge: badge?.dataset.status, text: row.textContent, top: row.offsetTop, price: item.price, status: item.status });
            if (badge && before?.get(id)?.badge && before.get(id).badge !== badge.dataset.status && !document.hidden) {
                badge.animate([{ scale: 1 }, { scale: 1.06 }, { scale: 1 }],
                    { id: 'status-change', duration: 260, easing: 'ease-out' });
            }
            nodes.set(id, row);
        }
        previous.current = { rows, scope };
        if (!before || document.hidden) return;
        if (before.size && !rows.size) {
            list.animate([{ opacity: .5 }, { opacity: 1 }], { id: 'row-empty', duration: 160 });
        }
        let remaining = 16;
        for (const [id, current] of rows) {
            const row = nodes.get(id);
            const old = before.get(id);
            if (!remaining) break;
            const changed = old && (old.text !== current.text || old.price !== current.price || old.status !== current.status);
            const shifted = old && before.size !== rows.size && old.top !== current.top;
            if (old && !changed && !shifted) continue;
            const bounds = row.getBoundingClientRect();
            if (bounds.bottom < 0 || bounds.top > window.innerHeight) continue;
            remaining--;
            if (!old) {
                row.animate([{ opacity: .3, translate: '0 5px' }, { opacity: 1, translate: '0 0' }],
                    { id: 'row-enter', duration: 180, easing: 'ease-out' });
            } else if (changed) {
                row.animate([{ backgroundColor: 'rgb(25 181 102 / 16%)' },
                    { backgroundColor: 'transparent' }], { id: 'row-change', duration: 540 });
            } else if (shifted) {
                row.animate([{ translate: '0 ' + Math.max(-64, Math.min(64, old.top - current.top)) + 'px' }, { translate: '0 0' }],
                    { id: 'row-shift', duration: 190, easing: 'ease-out' });
            }
        }
    }, [container, items, scope, start]);
}
