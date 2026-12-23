import { useRef, useState } from 'react';
import CustomerIcon from './CustomerIcon';
import FilterDrawer from './FilterDrawer';

export default function DirectoryFilters({ children, count, t }) {
    const drawer = useRef(null);
    const [open, setOpen] = useState(false);
    const title = t('الفلاتر والترتيب', 'Filters & sort');
    return <>
        <button type="button" className="directory-secondary directory-filter-toggle"
            aria-haspopup="dialog" aria-expanded={open} aria-label={count ? title + ' (' + count + ')' : title}
            onClick={() => {
                delete drawer.current.dataset.closing;
                drawer.current.showModal();
                setOpen(true);
            }}>
            <CustomerIcon name="controls" />
            {count > 0 && <strong>({count})</strong>}
        </button>
        <FilterDrawer drawer={drawer} title={title} t={t} onClose={() => setOpen(false)}>
            <div className="directory-toolbar">{children}</div>
        </FilterDrawer>
    </>;
}
