import { useRef } from 'react';

export default function CustomerNotificationRow({ title, detail, event: kind, date, exactDate, dateTime, href, unread, onOpen, onRemove }) {
    const pointer = useRef(null);
    const skipClick = useRef(false);

    function start(event) {
        if (!event.isPrimary || event.button !== 0) return;
        skipClick.current = false;
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false };
    }

    function move(event) {
        const swipe = pointer.current;
        if (!swipe || swipe.id !== event.pointerId) return;
        const row = event.currentTarget;
        const x = event.clientX - swipe.x;
        const y = event.clientY - swipe.y;

        if (!swipe.moving) {
            if (Math.abs(y) > 8 && Math.abs(y) > Math.abs(x)) { pointer.current = null; return; }
            if (Math.abs(x) < 8 || Math.abs(x) <= Math.abs(y)) return;
            swipe.moving = true;
            row.setPointerCapture(event.pointerId);
            row.dataset.swiping = '';
        }
        row.style.transform = 'translateX(' + x + 'px)';
        row.style.opacity = String(1 - Math.min(.65, Math.abs(x) / row.offsetWidth));
    }

    async function end(event) {
        const swipe = pointer.current;
        if (!swipe || swipe.id !== event.pointerId) return;
        if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return;
        pointer.current = null;
        if (!swipe.moving) return;
        const row = event.currentTarget;
        skipClick.current = true;
        if (event.type === 'pointerup' && Math.abs(event.clientX - swipe.x) > row.offsetWidth / 2 && await onRemove()) return;
        delete row.dataset.swiping;
        row.style.transform = '';
        row.style.opacity = '';
    }

    return <a className="reference-alert-row" data-unread={unread || undefined} href={href} aria-keyshortcuts="Delete" draggable={false}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onKeyDown={event => {
            if (event.key !== 'Delete') return;
            event.preventDefault();
            onRemove();
        }}
        onClick={event => {
            if (event.detail !== 0 && skipClick.current) { event.preventDefault(); return; }
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onOpen();
        }}>
        <strong><i aria-hidden="true" className="alert-symbol" data-event={kind}>
            {({ pending: '…', confirmed: '✓', cancelled: '×', rejected: '×', expired: '◷', completed: '✓',
                paid: '$', payment_failed: '!', refund_started: '↻', refund_review: '!', refunded: '↩', pickup_reminder: '◷' })[kind]}
        </i>{title}</strong>{detail && <span dir="auto">{detail}</span>}
        <time dateTime={dateTime} title={exactDate}>{date}</time>
    </a>;
}
