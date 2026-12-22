import { useId, useState } from 'react';

export default function DirectoryFilters({ children, count, t }) {
    const id = useId();
    const [open, setOpen] = useState(false);
    return <>
        <button type="button" className="directory-secondary directory-filter-toggle"
            aria-controls={id} aria-expanded={open} onClick={() => setOpen(value => !value)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M3 7h4m4 0h10M3 17h10m4 0h4" />
                <circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" />
            </svg>
            {t('الفلاتر والترتيب', 'Filters & sort')}
            {count > 0 && <strong>({count})</strong>}
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="m3 6 5 5 5-5" />
            </svg>
        </button>
        <div className="directory-toolbar" id={id} data-collapsed={!open}>{children}</div>
    </>;
}
