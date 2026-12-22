import dismissDialog from '../../components/dismissDialog';
import { useEffect, useId, useRef } from 'react';
import '../../styles/ownerAccountDialog.css';

export default function OwnerProfileDialog({ title, closeLabel, onClose, busy, children, iconClose = false }) {
    const dialog = useRef(null);
    const dismiss = () => dismissDialog(dialog.current, onClose);
    const outside = useRef(false);
    const headingId = useId();

    useEffect(() => {
        const node = dialog.current;
        const opener = document.activeElement;
        node.showModal();
        node.querySelector('[data-dialog-focus]')?.focus();
        return () => {
            node.close();
            if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    function close(event) {
        event.preventDefault();
        if (!busy) dismiss();
    }

    return <dialog className="owner-account-dialog" ref={dialog} aria-labelledby={headingId} aria-busy={busy || undefined}
        onCancel={close}
        onPointerDown={event => { outside.current = event.target === dialog.current; }}
        onClick={event => { if (outside.current && event.target === dialog.current) close(event); outside.current = false; }}>
        <header>
            <h3 id={headingId}>{title}</h3>
            <button type="button" className={iconClose ? 'owner-profile-outline admin-profile-close' : 'owner-profile-outline'}
                aria-label={iconClose ? closeLabel : undefined} disabled={busy} onClick={close}>
                {iconClose ? <span aria-hidden="true">×</span> : closeLabel}
            </button>
        </header>
        {children}
    </dialog>;
}
