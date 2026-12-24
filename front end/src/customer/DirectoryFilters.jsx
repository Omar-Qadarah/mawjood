import { useRef, useState } from 'react';
import FilterTrigger from '../components/fields/FilterTrigger';
import FilterDrawer from './FilterDrawer';

export default function DirectoryFilters({ children, count, t, extra }) {
    const drawer = useRef(null);
    const [open, setOpen] = useState(false);
    const title = t('الفلاتر والترتيب', 'Filters & sort');
    return <>
        <FilterTrigger className="directory-secondary directory-filter-toggle" {...{ title, count, open, drawer }}
            badge={'(' + count + ')'} onOpen={() => setOpen(true)} />
        <FilterDrawer drawer={drawer} title={title} t={t} onClose={() => setOpen(false)}>
            <div className="directory-toolbar">{children}</div>
            {extra}
        </FilterDrawer>
    </>;
}
