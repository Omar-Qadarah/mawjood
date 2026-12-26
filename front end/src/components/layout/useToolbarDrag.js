import { useRef, useState } from 'react';

export default function useToolbarDrag({ margin, setPreferences, mode, travelX, travelY, picker, grip, layer, bar }) {
    const drag = useRef(null);
    const [dragging, setDragging] = useState(false);

    function updatePosition(x, y) {
        const fraction = (value, range) => range ? Math.min(1, Math.max(0, (value - margin) / range)) : 0;
        setPreferences(previous => ({
            ...previous,
            positions: { ...previous.positions, [mode]: [fraction(x, travelX), fraction(y, travelY)] },
        }));
    }

    function resetPosition() {
        setPreferences(previous => ({
            ...previous,
            positions: { ...previous.positions, [mode]: null },
        }));
        picker.current.hidePopover();
        grip.current.focus({ preventScroll: true });
    }

    function moveFromViewport(left, top) {
        const frame = layer.current.getBoundingClientRect();
        updatePosition(left - Math.max(0, frame.left), top - Math.max(0, frame.top));
    }

    function startDrag(event) {
        if (event.button !== 0 || drag.current) return;
        const bounds = bar.current.getBoundingClientRect();
        drag.current = { id: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
        event.currentTarget.setPointerCapture(event.pointerId);
        picker.current.hidePopover();
    }

    function moveDrag(event) {
        if (drag.current?.id !== event.pointerId) return;
        setDragging(true);
        moveFromViewport(event.clientX - drag.current.x, event.clientY - drag.current.y);
    }

    function endDrag(event) {
        if (drag.current?.id !== event.pointerId) return;
        drag.current = null;
        setDragging(false);
    }

    function moveWithKey(event) {
        const offsets = { ArrowLeft: [-18, 0], ArrowRight: [18, 0], ArrowUp: [0, -18], ArrowDown: [0, 18] };
        const offset = offsets[event.key];
        if (event.key === 'Home') resetPosition();
        else if (offset) {
            const bounds = bar.current.getBoundingClientRect();
            moveFromViewport(bounds.left + offset[0], bounds.top + offset[1]);
        } else return;
        event.preventDefault();
    }

    return { dragging, startDrag, moveDrag, endDrag, moveWithKey, resetPosition };
}
