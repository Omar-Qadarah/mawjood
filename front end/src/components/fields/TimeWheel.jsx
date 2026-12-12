import { useEffect, useRef } from 'react';

const pad = value => String(value).padStart(2, '0');

export default function TimeWheel({ label, value, max, onChange, initialFocus = false }) {
    const wheel = useRef(null);
    const drag = useRef(null);

    function select(next) {
        const node = wheel.current;
        const position = Math.max(0, Math.min(max, next));
        node.scrollTop = position * node.firstElementChild.offsetHeight;
        onChange(position);
    }

    useEffect(() => {
        const node = wheel.current;
        node.scrollTop = value * node.firstElementChild.offsetHeight;
        // Set the starting position or reset after switching to or from midnight.
    }, [max]);

    useEffect(() => { if (initialFocus) wheel.current.focus({ preventScroll: true }); }, [initialFocus]);

    return <div className="time-wheel-column">
        <span>{label}</span>
        <div className="time-wheel-options" ref={wheel} tabIndex={0} role="spinbutton" aria-label={label}
            aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={pad(value)}
            onScroll={event => {
                const node = event.currentTarget;
                onChange(Math.min(max, Math.max(0, Math.round(node.scrollTop / node.firstElementChild.offsetHeight))));
            }}
            onKeyDown={event => {
                const offsets = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 };
                if (event.key === 'Home' || event.key === 'End' || Object.hasOwn(offsets, event.key)) {
                    event.preventDefault();
                    select(event.key === 'Home' ? 0 : event.key === 'End' ? max : value + offsets[event.key]);
                }
            }}
            onPointerDown={event => {
                if (event.pointerType !== 'mouse' || event.button !== 0) return;
                drag.current = { y: event.clientY, top: wheel.current.scrollTop, moved: false };
            }}
            onPointerMove={event => {
                const start = drag.current;
                if (!start || !event.buttons) return;
                const distance = start.y - event.clientY;
                if (!start.moved && Math.abs(distance) < 4) return;
                if (!start.moved) {
                    start.moved = true;
                    wheel.current.dataset.dragging = 'true';
                    wheel.current.setPointerCapture(event.pointerId);
                }
                wheel.current.scrollTop = start.top + distance;
            }}
            onPointerUp={() => {
                if (drag.current?.moved) {
                    delete wheel.current.dataset.dragging;
                    select(Math.round(wheel.current.scrollTop / wheel.current.firstElementChild.offsetHeight));
                }
                drag.current = null;
            }}
            onPointerCancel={() => { delete wheel.current.dataset.dragging; drag.current = null; }}>
            {Array.from({ length: max + 1 }, (_, number) => <span key={number} aria-hidden="true"
                data-selected={number === value || undefined} onClick={() => select(number)}>{pad(number)}</span>)}
        </div>
    </div>;
}
