import { useLayoutEffect, useRef } from 'react';

export default function MetricCount({ value, format }) {
    const label = useRef(null);
    const displayed = useRef(0);
    const formatted = format(value);
    useLayoutEffect(() => {
        const node = label.current;
        const from = displayed.current;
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
        const start = performance.now();
        let frame;

        node.textContent = format(from);
        function update(now) {
            if (document.hidden || motion.matches || now - start >= 360) {
                finish();
                return;
            }
            const progress = Math.min(1, Math.max(0, (now - start) / 360));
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
