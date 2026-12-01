import { useEffect, useState } from 'react';
import { api } from '../admin/api';
import { Icon, Notice } from '../admin/ui';

const cards = [
    ['pending', 'Pending reservations', 'pending_reservations', 'reservations'],
    ['low', 'Low stock', 'low_stock_listings', 'inventory'],
    ['expiring', 'Expiring batches', 'expiring_batches', 'expiry'],
];

export function OwnerOverview({ pharmacy, onOpen }) {
    const [counts, setCounts] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        const query = new URLSearchParams({ pharmacy_id: pharmacy.id });
        api('/pharmacy-operations/overview?' + query, { signal: request.signal })
            .then(({ data }) => { if (!request.signal.aborted) setCounts(data); })
            .catch((exception) => { if (!request.signal.aborted) setError(exception.message); });

        return () => request.abort();
    }, [pharmacy.id]);

    return <section aria-labelledby="owner-overview-heading">
        <header className="page-heading"><div><h1 id="owner-overview-heading">Overview</h1><p>{pharmacy.name_en}</p></div></header>
        <Notice error>{error}</Notice>
        <div className="stats-grid owner-overview-grid" aria-busy={!counts && !error}>
            {cards.map(([view, title, field, icon]) => <button type="button" className="stat stat-link"
                key={view} onClick={() => onOpen(view)}>
                <span className="stat-icon"><Icon name={icon} /></span>
                <div><p>{title}</p><strong>{counts?.[field]?.toLocaleString() ?? '—'}</strong></div>
            </button>)}
        </div>
    </section>;
}
