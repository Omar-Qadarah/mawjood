import dismissDialog from '../components/dismissDialog';
import { useEffect, useId, useRef } from 'react';

export default function CustomerDialog({ title, children, onClose }) {
    const dialog = useRef(null);
    const dismiss = () => dismissDialog(dialog.current, onClose);
    const titleId = useId();
    useEffect(() => {
        const element = dialog.current;
        const previous = document.activeElement;
        element.showModal();
        return () => {
            element.close();
            previous?.focus({ preventScroll: true });
        };
    }, []);
    return <dialog ref={dialog} className="reference-dialog" aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); dismiss(); }}
        onClick={event => {
            if (event.target !== event.currentTarget) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
        }}>
        <h2 id={titleId}>{title}</h2>{children}
    </dialog>;
}
