import { useEffect, useRef } from 'react';

export default function useModalDialog(focusSelector) {
    const dialog = useRef(null);
    useEffect(() => {
        const node = dialog.current;
        const opener = document.activeElement;
        node.showModal();
        if (focusSelector) node.querySelector(focusSelector)?.focus();
        return () => {
            node.close();
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        };
    }, [focusSelector]);
    return dialog;
}

export function isBackdropClick(event) {
    if (event.target !== event.currentTarget) return false;
    const box = event.currentTarget.getBoundingClientRect();
    return event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom;
}
