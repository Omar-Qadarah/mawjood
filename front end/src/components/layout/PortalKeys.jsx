import { useEffect, useRef } from 'react';
import './PortalKeys.css';

function focusMain() {
    const main = document.querySelector('.owner-layout main, .admin-root main');
    if (!main || main.closest('[inert]')) return;
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start', behavior: 'instant' });
}

export default function PortalKeys({ language, admin = false, navigate, page }) {
    const dialog = useRef(null);
    const pending = useRef(null);
    const ar = language === 'ar';
    const destinations = [
        ['dashboard', 'لوحة المعلومات', 'Dashboard'],
        ['reservations', 'الحجوزات', 'Reservations'],
        admin ? ['medicines', 'الأدوية', 'Medicines'] : ['inventory', 'المخزون', 'Inventory'],
        ['today', 'اليوم', 'Today'],
    ];
    function go(section) {
        if (dialog.current.open) dialog.current.close();
        if (page === section) return focusMain();
        pending.current = section;
        navigate(section);
    }
    useEffect(() => {
        if (pending.current !== page) return;
        pending.current = null;
        const frame = requestAnimationFrame(focusMain);
        return () => cancelAnimationFrame(frame);
    }, [page]);

    useEffect(() => {
        function help() {
            if (!document.querySelector('dialog[open]')) dialog.current.showModal();
        }
        function shortcut(event) {
            if (event.key !== '?' && !(event.altKey && event.shiftKey && /^Digit[1-4]$/.test(event.code))) return;
            if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey ||
                document.querySelector('dialog[open], [popover="auto"]:popover-open, .owner-layout main[inert]') ||
                event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"]')) return;
            if (event.key === '?' && !event.altKey) {
                event.preventDefault();
                help();
            } else if (event.altKey && event.shiftKey && /^Digit[1-4]$/.test(event.code)) {
                event.preventDefault();
                go(destinations[Number(event.code.slice(-1)) - 1][0]);
            }
        }
        window.addEventListener('keydown', shortcut);
        window.addEventListener('mawjood:shortcuts', help);
        return () => {
            window.removeEventListener('keydown', shortcut);
            window.removeEventListener('mawjood:shortcuts', help);
        };
    });
    return <>
        <button type="button" className="mw-skip" onClick={focusMain}>{ar ? 'تخطّي إلى المحتوى' : 'Skip to content'}</button>
        <dialog ref={dialog} className="mw-keys" aria-labelledby="mw-keys-title">
            <h2 id="mw-keys-title">{ar ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts'}</h2>
            {destinations.map(([section, label, name], i) =>
                <button key={section} type="button" aria-keyshortcuts={'Alt+Shift+' + (i + 1)} onClick={() => go(section)}>
                    {ar ? label : name}<kbd dir="ltr">Alt + Shift + {i + 1}</kbd>
                </button>)}
            <p>{ar ? 'البحث السريع' : 'Quick search'}<kbd dir="ltr">Ctrl / ⌘ + K</kbd></p>
            <p>{ar ? 'عرض الاختصارات' : 'Show shortcuts'}<kbd>?</kbd></p>
            <button type="button" onClick={() => dialog.current.close()}>{ar ? 'إغلاق' : 'Close'}<kbd>Esc</kbd></button>
        </dialog>
    </>;
}
