import { useId } from 'react';
import { dismiss } from './useDrawerSwipe';
import './filter-drawer.css';

export default function FilterDrawer({ drawer, title, t, heading, children, onClose }) {
    const id = useId();
    return <dialog ref={drawer} onClose={onClose} className="mw-drawer filter-panel" aria-labelledby={id}
        onCancel={e => { e.preventDefault(); dismiss(drawer.current); }}
        onClick={e => { if (e.target === drawer.current) dismiss(drawer.current); }}>
        <div>
            {heading}
            <h2 id={id}>{title}</h2>
            {children}
            <button type="button" className="filter-done" onClick={() => dismiss(drawer.current)}>
                {t('تم', 'Done')}
            </button>
        </div>
    </dialog>;
}
