import { useEffect, useRef, useState } from 'react';
import { compactCards, overlaps, packCards } from './packCards.js';
import { chartTypes, defaults, metricKeys, readDashboard, saveDashboard } from './dashboardData.js';

const ownerBoard = { read: readDashboard, save: saveDashboard, defaults, metricKeys, chartTypes, container: '.owner-layout', compactWidth: 810 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function minimumHeight(config, key, type, width) {
    const dimensions = config.dimensions?.(key, width < 540, 4, width);
    if (dimensions) return dimensions.minimumHeight;
    if (config.metricKeys.includes(key)) return 96;
    if (key === 'jordanMap') return config === ownerBoard ? 350 : 396;
    if (key === 'financial') return width < 420 ? 338 : 290;
    if (key === 'upNext') return 160;
    const pie = type === 'pie';
    return pie ? (width < 340 ? 370 : 252) : (key === 'activity' ? 242 : 215);
}

function arrange(config, layout, width, compact, mobile, queueLength) {
    const columns = compact ? 2 : 4;
    const gap = compact ? 8 : 12;
    const step = (width + gap) / columns;
    const pairedHeight = config === ownerBoard ? 376 : 410;
    const queued = [];

    for (const key of layout.order.filter(key => !layout.hidden.includes(key))) {
        const dimensions = config.dimensions?.(key, compact, columns, width);
        const metric = config.metricKeys.includes(key);
        const minimum = config.chartTypes[key] ? Math.min(width, 270) : Math.min(width, step - gap);
        const base = dimensions?.span ?? (metric ? 1 : compact ? columns :
            key === 'jordanMap' ? 1 : key === 'financial' ? 3 :
            key === 'activity' || key === 'upNext' ? columns : 2);
        const saved = layout.sizes[key];
        const span = Number(saved?.span) > 0 ? Number(saved.span) : Math.max(base, Math.ceil((minimum + gap) / step));
        const w = clamp(span * step - gap, minimum, width);
        const natural = dimensions?.height ?? (metric ? (compact ? 104 : 110)
            : key === 'jordanMap' ? (compact ? 430 : pairedHeight)
            : key === 'financial' ? (compact ? 350 : pairedHeight)
            : key === 'upNext' ? 338 : key === 'activity' ? 365 : 290);
        const minHeight = mobile && metric ? (width < 340 ? 82 : 76) : minimumHeight(config, key, layout.type[key], w);
        let h = Math.max(minHeight, Number(saved?.height) > 0 ? Number(saved.height) : natural);
        if (mobile && !saved?.height) {
            if (metric) h = width < 340 ? 82 : 76;
            else if (key === 'jordanMap') h = width < 350 ? 300 : 270;
            else if (key === 'financial') h = layout.type[key] === 'pie' ? Math.max(290, minHeight) : 290;
            else if (key === 'upNext') h = queueLength == null ? 220 : clamp(64 + queueLength * 72, 118, 310);
            else h = Math.max(minHeight, key === 'activity' ? 285 : 265);
        }
        queued.push({ key, w, h, minimum });
    }
    const packed = packCards(queued, width, gap, layout.slots[columns]);
    return { packed, columns, gap, step };
}

function magnet(value, stops, reach) {
    const nearest = stops.reduce((best, stop) => best == null || Math.abs(stop - value) < Math.abs(best - value) ? stop : best, null);
    const distance = nearest == null ? Infinity : Math.abs(nearest - value);
    if (distance >= reach) return { value };
    const pull = 1 - distance / reach;
    return { value: pull >= .72 ? nearest : value + (nearest - value) * pull, line: nearest, pull };
}

function fitResize(start, target, fits) {
    if (fits(target)) return target;
    let low = 0, high = 1;
    let fitted = { x: start.x, y: start.y, w: start.w, h: start.h };
    // Interpolate both moving edges together so the opposite corner stays anchored.
    for (let i = 0; i < 16; i++) {
        const fraction = (low + high) / 2;
        const rect = {
            x: start.x + (target.x - start.x) * fraction,
            y: start.y + (target.y - start.y) * fraction,
            w: start.w + (target.w - start.w) * fraction,
            h: start.h + (target.h - start.h) * fraction,
        };
        if (fits(rect)) {
            low = fraction;
            fitted = rect;
        } else high = fraction;
    }
    return fitted;
}

export default function useDashboardLayout(editing, rtl, config = ownerBoard, queueLength) {
    const board = useRef(null);
    const pointer = useRef(null);
    const [layout, setLayout] = useState(config.read);
    const [history, setHistory] = useState([]);
    const [future, setFuture] = useState([]);
    const [drag, setDrag] = useState(null);
    const [measured, setMeasured] = useState(() => {
        // Reserve the mobile metrics row before ResizeObserver measures the board.
        const mobile = window.matchMedia('(max-width: 730px)').matches;
        return { width: 0, compact: mobile, mobile };
    });

    useEffect(() => {
        const element = board.current;
        const observer = new ResizeObserver(([entry]) => {
            const container = element.closest(config.container);
            if (!container || !element.isConnected) return;
            const width = entry.contentRect.width;
            const mobile = window.matchMedia('(max-width: 730px)').matches;
            const compact = mobile || container.clientWidth < config.compactWidth;
            setMeasured(current => current.width === width && current.compact === compact && current.mobile === mobile
                ? current : { width, compact, mobile });
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [config]);

    const width = measured.width || 1;
    const insights = measured.mobile && !editing && !Object.keys(layout.slots[2] ?? {}).length
        ? layout.order.filter(key => config.metricKeys.includes(key) && !layout.hidden.includes(key)) : [];
    const canvasLayout = insights.length ? {
        ...layout, order: layout.order.filter(key => !insights.includes(key)), slots: {},
    } : layout;
    const { packed, gap, columns, step } = arrange(config, canvasLayout, width, measured.compact, measured.mobile, queueLength);
    const height = Math.max(0, ...Object.values(packed).map(card => card.y + card.h), drag ? drag.y + drag.h : 0);

    function commit(next) {
        setFuture([]);
        setHistory(previous => [...previous.slice(-29), layout]);
        setLayout(next);
        config.save(next);
    }

    function redo() {
        if (!future.length) return;
        const next = future.at(-1);
        setFuture(future.slice(0, -1));
        setHistory(previous => [...previous, layout]);
        setLayout(next);
        config.save(next);
    }

    function undo() {
        if (!history.length) return;
        setFuture(previous => [...previous, layout]);
        const previous = history.at(-1);
        setHistory(history.slice(0, -1));
        setLayout(previous);
        config.save(previous);
    }

    function cardSlots(rectangles = packed) {
        return Object.fromEntries(Object.values(rectangles).map(card => [card.key, { x: card.x / width, y: card.y }]));
    }

    function auto() {
        const compacted = compactCards(packed, width, gap);
        if (Object.values(compacted).every(card => card === packed[card.key])) return;
        const slots = cardSlots(compacted);
        commit({ ...layout, slots: { ...layout.slots, [columns]: slots } });
    }

    function commitCardChange(next) {
        const slots = cardSlots();
        for (const key of Object.keys(slots)) {
            if (layout.type[key] === next.type[key] || next.hidden.includes(key)) continue;
            const position = slots[key];
            delete slots[key];
            slots[key] = position;
        }
        commit({ ...next, slots: { ...next.slots, [columns]: slots } });
    }

    function positionCard(key, rect, resize = false) {
        const slots = cardSlots();
        slots[key] = { x: rect.x / width, y: rect.y };
        if (measured.mobile && resize) {
            // Anchor the resized card first so adjacent cards can move down.
            const reordered = { [key]: slots[key], ...slots };
            const cards = Object.values(packed).map(card => card.key === key ? { ...card, ...rect } : card);
            Object.assign(slots, cardSlots(packCards(cards, width, gap, reordered)));
        }
        const sizes = resize ? { ...layout.sizes, [key]: { span: (rect.w + gap) / step, height: rect.h } } : layout.sizes;
        commit({ ...layout, sizes, slots: { ...layout.slots, [columns]: slots } });
    }

    function start(event, key, side) {
        if (event.button !== 0 || !packed[key]) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const card = packed[key];
        pointer.current = { ...card, side, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY };
        setDrag({ ...card, side });
    }

    function move(event) {
        const start = pointer.current;
        if (start?.pointerId !== event.pointerId) return;
        const dx = (event.clientX - start.startX) * (rtl ? -1 : 1);
        const dy = event.clientY - start.startY;
        if (!start.next && Math.hypot(dx, dy) < 4) return;
        const neighbors = Object.values(packed).filter(other => other.key !== start.key);
        const xLines = neighbors.flatMap(card => [card.x, card.x + card.w, card.x + card.w + gap, card.x - gap]);
        const yLines = neighbors.flatMap(card => [card.y, card.y + card.h, card.y + card.h + gap, card.y - gap]);
        let { x, y, w, h } = start;
        let inline, block;
        const { side } = start;
        if (side === 'drag') {
            const lead = magnet(x + dx, [0, ...xLines, ...xLines.map(line => line - w)], 21);
            const top = magnet(y + dy, [0, ...yLines, ...yLines.map(line => line - h)], 21);
            x = clamp(lead.value, 0, width - w);
            y = Math.max(0, top.value);
            inline = lead.line == null ? null : { ...lead, line: xLines.includes(lead.line) ? lead.line : lead.line + w };
            block = top.line == null ? null : { ...top, line: yLines.includes(top.line) ? top.line : top.line + h };
        } else {
            const leading = side.endsWith('start'), trailing = side.endsWith('end');
            const upper = side.startsWith('top'), lower = side.startsWith('bottom');
            if (leading || trailing) {
                const at = leading ? x : x + w;
                inline = magnet(at + dx, [...xLines, ...neighbors.map(card => leading ? x + w - card.w : x + card.w)], 27);
                const edge = leading ? clamp(inline.value, 0, x + w - start.minimum) : clamp(inline.value, x + start.minimum, width);
                w = leading ? x + w - edge : edge - x;
                if (leading) x = edge;
            }
            if (upper || lower) {
                const minHeight = Math.min(start.h, minimumHeight(config, start.key, layout.type[start.key], w));
                const at = upper ? y : y + h;
                block = magnet(at + dy, [...yLines, ...neighbors.map(card => upper ? y + h - card.h : y + card.h)], 27);
                const edge = upper ? clamp(block.value, 0, Math.max(0, y + h - minHeight)) : clamp(block.value, y + minHeight, y + 1400);
                h = upper ? y + h - edge : edge - y;
                if (upper) y = edge;
            }
        }
        const fits = rect => (measured.mobile && side !== 'drag') || !neighbors.some(card => overlaps(rect, card, gap));
        const target = { x, y, w, h };
        const rect = side === 'drag' ? target : fitResize(start, target, candidate =>
            candidate.h >= Math.min(start.h, minimumHeight(config, start.key, layout.type[start.key], candidate.w)) && fits(candidate));
        const snapped = rect === target ? { inline, block } : {};
        start.next = { key: start.key, side, ...rect, ...snapped, valid: fits(rect) };
        setDrag(start.next);
    }

    function finish(event) {
        const start = pointer.current;
        if (start?.pointerId !== event.pointerId) return;
        pointer.current = null;
        const next = start.next;
        if (next?.valid && event.type === 'pointerup'
            && ['x', 'y', 'w', 'h'].some(key => Math.abs(next[key] - start[key]) > .1)) {
            positionCard(start.key, next, start.side !== 'drag');
        }
        setDrag(null);
    }

    function keyboardMove(event, key) {
        const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
        if (!direction) return;
        event.preventDefault();
        const card = packed[key];
        const target = { ...card,
            x: clamp(card.x + direction[0] * (rtl ? -1 : 1) * step, 0, width - card.w),
            y: Math.max(0, card.y + direction[1] * (card.h + gap)),
        };
        if ((target.x !== card.x || target.y !== card.y)
            && !Object.values(packed).some(other => other.key !== key && overlaps(target, other, gap))) positionCard(key, target);
    }

    return { board, layout, insights, packed, height, drag, editing, measured, commit: commitCardChange, redo, canRedo: future.length > 0, undo, canUndo: history.length > 0,
        start, move, finish, keyboardMove, reset: () => commit(config.defaults), auto };
}
