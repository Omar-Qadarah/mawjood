import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import CustomerDialog from './CustomerDialog';
import CustomerIcon from './CustomerIcon';

export default function RecentSearches({ terms, ar, onChange, onSearch }) {
    const [open, setOpen] = useState(false);
    const [slot, setSlot] = useState(null);
    const hasTerms = terms.length > 0;
    useEffect(() => {
        if (!hasTerms) return;
        const narrow = matchMedia('(max-width: 420px)');
        const move = () => setSlot(narrow.matches ? document.getElementById('mobile-search-history') : null);
        move();
        narrow.addEventListener('change', move);
        return () => narrow.removeEventListener('change', move);
    }, [hasTerms]);
    const title = ar ? 'عمليات البحث الأخيرة' : 'Recent searches';
    if (!terms.length) return null;

    function update(next) {
        if (!next.length) setOpen(false);
        onChange(next);
    }

    const trigger = <button type="button" className="recent-trigger" aria-label={title} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <CustomerIcon name="history" />
    </button>;
    return <>
        {slot ? createPortal(trigger, slot) : trigger}
        {open && createPortal(<CustomerDialog title={title} onClose={() => setOpen(false)}>
            <div className="recent-list" dir={ar ? 'rtl' : 'ltr'}>
                {terms.map(term => <div key={term}>
                    <button type="button" onClick={() => { setOpen(false); onSearch(term); }}>
                        <CustomerIcon name="search" /><bdi>{term}</bdi>
                    </button>
                    <button type="button" aria-label={(ar ? 'حذف ' : 'Remove ') + term}
                        onClick={() => update(terms.filter(value => value !== term))}>
                        <CustomerIcon name="close" />
                    </button>
                </div>)}
                <div>
                    <button type="button" onClick={() => update([])}>{ar ? 'مسح الكل' : 'Clear all'}</button>
                    <button type="button" onClick={() => setOpen(false)}>{ar ? 'إغلاق' : 'Close'}</button>
                </div>
            </div>
        </CustomerDialog>, document.body)}
    </>;
}
