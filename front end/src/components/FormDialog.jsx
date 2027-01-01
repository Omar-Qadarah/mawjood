import { useLayoutEffect } from 'react';
import { isBackdropClick } from './useModalDialog';
import AdminIcon from './layout/AdminIcon.jsx';

export default function FormDialog({ dialog, className, titleId, title, saving, inFlight, onClose, t, children }) {
    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, [dialog]);

    function cancel(event) {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (!inFlight.current) onClose();
    }

    function backdrop(event) {
        if (!inFlight.current && isBackdropClick(event)) onClose();
    }

    return <dialog ref={dialog} className={'admin-dialog ' + className} aria-labelledby={titleId}
        onCancel={cancel} onClick={backdrop}>
        <header>
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="admin-outline admin-icon-button" aria-label={t('إغلاق النافذة', 'Close dialog')}
                disabled={saving} onClick={onClose}><AdminIcon name="close" /></button>
        </header>
        {children}
    </dialog>;
}
