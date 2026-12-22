import { useLayoutEffect, useRef } from 'react';

export default function MetricCount({ value, format }) {
    const label = useRef(null);
    const first = useRef(value);
    const formatted = format(value);
    useLayoutEffect(() => {
        const node = label.current;
        if (first.current !== value || !Number.isSafeInteger(value) || value < 1 ||
            document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const start = performance.now();
        let frame;
        let last;
        function update(now) {
            const progress = Math.min(1, Math.max(0, (now - start) / 360));
            const count = Math.round(value * (1 - (1 - progress) ** 3));
            if (count !== last) node.textContent = format(count);
            last = count;
            if (progress < 1) frame = requestAnimationFrame(update);
        }
        frame = requestAnimationFrame(update);
        return () => { cancelAnimationFrame(frame); };
    }, [value, formatted]);
    return <bdi><span className="metric-label">{formatted}</span><span aria-hidden="true" ref={label}>{formatted}</span></bdi>;
}
