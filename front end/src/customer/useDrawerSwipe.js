import { useEffect } from 'react';
import { flushSync } from 'react-dom';

export function useDrawerSwipe(ar, blocked, setPanel, scope) {
    useEffect(() => {
        const media = matchMedia('(max-width:730px)');
        const direction = ar ? -1 : 1;
        let gesture;
        function remove() {
            document.removeEventListener('touchmove', move, true);
            document.removeEventListener('touchend', finish, true);
            document.removeEventListener('touchcancel', cancel, true);
            gesture = null;
        }
        function start(event) {
            if (gesture) return cancel();
            if (!media.matches || event.touches.length !== 1 || event.defaultPrevented) return;
            const { clientX: x, clientY: y } = event.touches[0];
            const drawer = document.querySelector('.mw-drawer[open]');
            if (drawer && scope && scope.current !== drawer) return;
            if (drawer && (drawer.hasAttribute('data-closing') || !drawer.contains(event.target))) return;
            if (!drawer && ((ar ? innerWidth - x : x) > 24 || blocked ||
                event.target.closest('input,textarea,select,[contenteditable],canvas,[role="slider"],.medicine-map') ||
                document.querySelector('dialog[open],[aria-modal="true"]:not([hidden]),[popover="auto"]:popover-open'))) return;
            gesture = { x, y, opening: !drawer, time: event.timeStamp };
            document.addEventListener('touchmove', move, { capture: true, passive: false });
            document.addEventListener('touchend', finish, true);
            document.addEventListener('touchcancel', cancel, true);
        }
        function move(event) {
            const g = gesture;
            const dx = direction * (event.touches[0].clientX - g.x);
            const dy = Math.abs(event.touches[0].clientY - g.y);
            if (!g.node) {
                if (Math.max(Math.abs(dx), dy) < 5) return;
                if (!event.cancelable || dy >= Math.abs(dx) || (g.opening ? dx < 0 : dx > 0)) return remove();
                event.preventDefault();
                if (g.opening) flushSync(() => setPanel('drawer'));
                g.node = document.querySelector('.mw-drawer[open]');
                if (!g.node) return remove();
                g.node.dataset.drag = '';
                g.width = g.node.offsetWidth;
            }
            if (event.cancelable) event.preventDefault();
            g.distance = dx * (g.opening ? 1 : -1);
            const progress = Math.min(1, Math.max(0, dx / g.width + (g.opening ? 0 : 1)));
            g.node.style.setProperty('--progress', progress);
        }
        function finish(event) {
            const g = gesture;
            if (g.node) {
                if (event?.cancelable) event.preventDefault();
                const commit = event && (g.distance > g.width * .38 ||
                    (g.distance > 42 && g.distance / (event.timeStamp - g.time) > .55));
                delete g.node.dataset.drag;
                g.node.style.removeProperty('--progress');
                if (g.opening ? !commit : commit) dismiss(g.node);
            }
            remove();
        }
        function cancel() { finish(null); }
        document.addEventListener('touchstart', start, { capture: true, passive: true });
        return () => {
            document.removeEventListener('touchstart', start, true);
            remove();
        };
    }, [ar, blocked, setPanel, scope]);
}

export function dismiss(dialog) {
    if (!dialog || dialog.hasAttribute('data-closing')) return;
    dialog.dataset.closing = '';
    const motion = dialog.getAnimations().find(a => a.transitionProperty === 'transform');
    const done = () => { if (dialog.open) dialog.close(); };
    if (motion) motion.finished.then(done, done);
    else done();
}
