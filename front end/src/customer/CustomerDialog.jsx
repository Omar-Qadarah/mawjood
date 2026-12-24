import useModalDialog, { isBackdropClick } from '../components/useModalDialog';
import dismissDialog from '../components/dismissDialog';
import { useId } from 'react';

export default function CustomerDialog({ title, children, onClose }) {
    const dialog = useModalDialog();
    const dismiss = () => dismissDialog(dialog.current, onClose);
    const titleId = useId();
    return <dialog ref={dialog} className="reference-dialog" aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); dismiss(); }}
        onClick={event => { if (isBackdropClick(event)) dismiss(); }}>
        <h2 id={titleId}>{title}</h2>{children}
    </dialog>;
}
