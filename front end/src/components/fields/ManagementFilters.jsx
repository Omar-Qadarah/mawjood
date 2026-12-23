import { Children, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CustomerIcon from '../../customer/CustomerIcon';
import FilterDrawer from '../../customer/FilterDrawer';
import useMobileLayout from '../../customer/useMobileLayout';
import { useDrawerSwipe } from '../../customer/useDrawerSwipe';
import ManagementHeading from './ManagementHeading';

function MobileFilters({ owner, language, children, onClear, onClose }) {
    const drawer = useRef(null);
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    useDrawerSwipe(ar, true);
    useLayoutEffect(() => {
        drawer.current.showModal();
    }, []);

    return <FilterDrawer heading={<ManagementHeading owner={owner} t={t} />} drawer={drawer} title={t('الفلاتر', 'Filters')} t={t} onClose={onClose}>
        <div className="management-fields">
            {Children.map(children, field => {
                if (!field || field.type === 'label') return field;
                const title = field.props['aria-label'];
                return <label><span>{title}</span>{field}</label>;
            })}
        </div>
        <button type="button" className="management-clear" onClick={onClear}>{t('مسح الفلاتر', 'Clear filters')}</button>
    </FilterDrawer>;
}

export default function ManagementFilters({ owner, language, className, children, onClear, count }) {
    const mobile = useMobileLayout();
    if (!mobile) return className ? <div className={className}>{children}</div> : children;
    return <FilterButton {...{ owner, language, children, onClear, count }} />;
}

function FilterButton({ owner, language, children, onClear, count }) {
    const trigger = useRef(null);
    const [open, setOpen] = useState(false);
    const title = language === 'ar' ? 'الفلاتر' : 'Filters';
    return <>
        <button ref={trigger} className="management-filter-toggle" type="button" aria-haspopup="dialog"
            aria-expanded={open} aria-label={count ? title + ' (' + count + ')' : title} onClick={() => setOpen(true)}>
            <CustomerIcon name="controls" />
            {count > 0 && <strong>{count}</strong>}
        </button>
        {open && createPortal(
            <MobileFilters owner={owner} language={language} onClear={onClear} onClose={() => setOpen(false)}>{children}</MobileFilters>,
            trigger.current.closest('.owner-layout, .admin-root') ?? document.getElementById('app')
        )}
    </>;
}
