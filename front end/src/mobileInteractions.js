// Use the same cancel path as Escape so each dialog keeps its own guards.
function installDialogSwipe() {
    let start;
    document.addEventListener('touchstart', event => {
        start = null;
        if (event.touches.length !== 1 || innerWidth > 767) return;
        const dialog = event.target.closest('dialog[open]');
        if (!dialog || dialog.scrollTop > 0 || dialog.matches('[closedby="none"],.time-wheel-dialog') ||
            event.target.closest('input,button,textarea,select,a,[contenteditable],canvas,.leaflet-container,[role="slider"]')) return;
        const { clientX: x, clientY: y } = event.touches[0];
        const rect = dialog.getBoundingClientRect();
        if (x < rect.left || x > rect.right || y < rect.top || y > Math.min(rect.bottom, rect.top + 72)) return;
        start = { x, y, dialog, time: event.timeStamp };
    }, { passive: true, capture: true });
    document.addEventListener('touchcancel', () => { start = null; }, { passive: true });
    document.addEventListener('touchend', event => {
        const origin = start;
        start = null;
        if (!origin || event.touches.length || event.timeStamp - origin.time > 850) return;
        const { dialog, x, y } = origin;
        const touch = event.changedTouches[0];
        const down = touch.clientY - y;
        if (down < 76 || down < 1.6 * Math.abs(touch.clientX - x) || !dialog.open ||
            dialog.scrollTop > 0 || dialog.querySelector('[aria-busy="true"]') ||
            dialog.matches('[aria-busy="true"],[data-leaving]')) return;
        if (dialog.requestClose) dialog.requestClose();
        else if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
    }, { passive: true, capture: true });
}

function installKeyboardLayout() {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let height = innerHeight;
    let frame;
    function update() {
        frame = 0;
        const field = document.activeElement;
        const editing = field?.matches('textarea,input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=file],[readonly]),[contenteditable=true]');
        const visible = viewport?.height ?? innerHeight;
        const keyboard = editing && innerWidth <= 767 && (viewport?.scale ?? 1) === 1 && height - visible > 110;
        root.toggleAttribute('data-keyboard', Boolean(keyboard));
        if (!editing) height = innerHeight;
        if (!keyboard) return;
        const bounds = field.getBoundingClientRect();
        const top = viewport?.offsetTop ?? 0;
        if (bounds.bottom > top + visible - 12 || bounds.top < top + 12) {
            field.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
        }
    }
    function schedule() {
        if (!frame) frame = requestAnimationFrame(update);
    }
    viewport?.addEventListener('resize', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
}

if (navigator.maxTouchPoints > 0) {
    installDialogSwipe();
    installKeyboardLayout();
}
