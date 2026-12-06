import { useEffect, useState } from 'react';
import { Icon } from '../admin/ui';
import { getOwnerAttention } from '../services/dashboard';

const refreshInterval = 30_000;

const alertTypes = [
    ['blocked', 'Reservations blocked by stock', 'reservations', 'blocked_reservations', 'Confirmation or pickup needs stock'],
    ['deadline', 'Reservations nearing deadlines', 'reservations', 'upcoming_reservations', 'Due within 60 minutes'],
    ['awaiting-response', 'Pending reservations needing a response', 'reservations', 'awaiting_response'],
    ['low', 'Low stock', 'inventory', 'low_stock_listings'],
    ['expiring', 'Expiring batches', 'expiry', 'expiring_batches', 'Within 30 days'],
    ['pharmacies', 'Waiting for admin approval', 'pharmacies', 'approval'],
];

export function OwnerAttention({ onOpen, revision }) {
    const [result, setResult] = useState(null);

    useEffect(() => {
        const request = new AbortController();
        let refreshing = false;

        async function refresh() {
            if (document.visibilityState === 'hidden' || refreshing) return;
            refreshing = true;
            try {
                const { data } = await getOwnerAttention(request.signal);
                if (!request.signal.aborted) setResult({ data });
            } catch {
                if (!request.signal.aborted) setResult(current => ({ ...current, error: true }));
            } finally {
                refreshing = false;
            }
        }

        refresh();
        const timer = window.setInterval(refresh, refreshInterval);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
            request.abort();
        };
    }, [revision]);

    const groups = result?.data?.flatMap(pharmacy => {
        const alerts = alertTypes.map(([view, title, icon, field, description]) => ({
            view, title, icon, description,
            count: field === 'approval' ? Number(pharmacy.status === 'pending') : Number(pharmacy[field]),
        })).filter(alert => alert.count > 0);
        return alerts.length ? [{ pharmacy, alerts }] : [];
    });

    return <section className="panel attention-panel" aria-labelledby="owner-attention-heading">
        <header className="panel-header"><div><h2 id="owner-attention-heading">Needs attention</h2><p>All your pharmacies</p></div></header>
        {groups?.length > 0 && result.error && <p className="owner-attention-state error-text" role="alert">
            Alerts could not refresh. Showing the last available counts.
        </p>}
        {groups?.length ? <div className="owner-attention-groups" aria-live="polite">
            {groups.map(({ pharmacy, alerts }) => <section key={pharmacy.id} aria-labelledby={'attention-pharmacy-' + pharmacy.id}>
                <h3 id={'attention-pharmacy-' + pharmacy.id}>{pharmacy.name_en}</h3>
                <div className="attention-links">
                    {alerts.map(({ view, title, icon, description, count }) => <a key={view}
                        href={'?pharmacy=' + pharmacy.id + '#' + view} onClick={event => {
                            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            onOpen(view, pharmacy.id);
                        }}>
                        <Icon name={icon} />
                        <div><strong>{title}</strong>{description && <p>{description}</p>}</div>
                        <span className="attention-count">{count.toLocaleString()}</span><Icon name="arrow" size={16} />
                    </a>)}
                </div>
            </section>)}
        </div> : <div className={'owner-attention-state' + (result?.error ? ' error-text' : '')} role={result?.error ? 'alert' : 'status'}>
            {result?.error ? 'Alerts are unavailable.' : !groups ? 'Loading alerts…'
                : <><span className="stat-icon"><Icon name="check" /></span><div><strong>All clear</strong><p>Nothing needs action at any of your pharmacies.</p></div></>}
        </div>}
    </section>;
}
