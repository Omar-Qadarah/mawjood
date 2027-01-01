import { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import SmartSearchPulse from './SmartSearchPulse.jsx';
import './smart-search-dialog.css';

export default function SmartSearchDialog({ arabic, term, theme, onCancel, heading, children }) {
    const dialog = useRef(null);
    const title = useId();
    useLayoutEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    return createPortal(
        <dialog ref={dialog} className="smart-search-dialog" data-theme={theme}
            lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'} aria-labelledby={title}
            onCancel={event => { event.preventDefault(); onCancel(); }}
            onKeyDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
            {!children && <SmartSearchPulse />}
            <div className="smart-pulse-bar" data-camera={heading ? true : undefined}>
                <span id={heading ? title : undefined}>{heading || <>
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="#6affae" aria-hidden="true">
                        <path d="M10 1Q11 10 20 11Q11 12 10 22Q9 12 0 11Q9 10 10 1M20 0L21 4L25 5L21 6L20 10L19 6L15 5L19 4Z" />
                    </svg>{arabic ? 'البحث الذكي' : 'Smart search'}
                </>}</span>
                <button type="button" aria-label={arabic ? 'إغلاق' : 'Close'} onClick={onCancel}>×</button>
            </div>
            <div className="smart-pulse-body">
                {children || <>
                    <h2 id={title} role="status">{arabic ? 'نتحقّق من اسم الدواء…' : 'Checking the medicine name…'}</h2>
                    <p dir="auto">{term}</p>
                    <div className="smart-pulse-track" aria-hidden="true" />
                </>}
                <button type="button" onClick={onCancel}>{arabic ? 'إلغاء' : 'Cancel'}</button>
            </div>
        </dialog>, document.body
    );
}
