import { useLayoutEffect, useRef } from 'react';

export default function MetricCount({ value, format }) {
    const label = useRef(null);
    const displayed = useRef(null);
    const formatted = format(value);
    useLayoutEffect(() => {
        const node = label.current;
        const from = displayed.current ?? 0;
        const motion = matchMedia('(prefers-reduced-motion: reduce)');
        function finish() {
            displayed.current = value;
            node.textContent = formatted;
        }
        if (from === value || !Number.isSafeInteger(value) || !Number.isSafeInteger(from) ||
            document.hidden || motion.matches) {
            finish();
            return;
        }
        const duration = displayed.current === null ? 360 : 240;
        const start = performance.now();
        let frame;

        node.textContent = format(from);
        function update(now) {
            if (document.hidden || motion.matches || now - start >= duration) {
                finish();
                return;
            }
            const progress = Math.min(1, Math.max(0, (now - start) / duration));
            const count = Math.round(from + (value - from) * (1 - (1 - progress) ** 3));
            if (count !== displayed.current) node.textContent = format(count);
            displayed.current = count;
            frame = requestAnimationFrame(update);
        }
        frame = requestAnimationFrame(update);
        return () => { cancelAnimationFrame(frame); };
    }, [value, formatted]);
    return <bdi><span className="metric-label">{formatted}</span><span aria-hidden="true" ref={label}>{formatted}</span></bdi>;
}
