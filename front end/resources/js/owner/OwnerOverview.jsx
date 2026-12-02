import { useEffect, useState } from 'react';
import { getOwnerOverview } from '../services/dashboard';
import { listReservations } from '../services/reservations';
import { DashboardTrend } from '../admin/DashboardTrend';
import { JordanMap } from '../admin/JordanMap';
import { formatReservationTime, ReservationDetails } from '../admin/ReservationDetails';
import { Icon, Notice, Status, TableAction } from '../admin/ui';


const cards = [
    ['pending', 'Pending reservations', 'pending_reservations', 'reservations'],
    ['low', 'Low stock', 'low_stock_listings', 'inventory'],
    ['expiring', 'Expiring batches', 'expiring_batches', 'expiry'],
];

const ownerLabels = {
    money: { option: 'Profit', title: 'Gross profit', description: 'Medicine sales less purchase costs', axis: 'Gross profit in JOD' },
    count: { value: 'reservations', option: 'Reservations', title: 'Completed reservations', description: 'Reservations picked up by customers', singular: 'completed reservation', plural: 'completed reservations', axis: 'Completed reservations' },
};

export function OwnerOverview({ pharmacy, onOpen, period, onPeriodChange, chart, onChartChange, mapProps }) {
    const [statistics, setStatistics] = useState(null);
    const [error, setError] = useState(null);
    const [activity, setActivity] = useState(null);
    const [selected, setSelected] = useState(null);
    const [revision, setRevision] = useState(0);

    useEffect(() => {
        const request = new AbortController();
        const query = new URLSearchParams({ pharmacy_id: pharmacy.id });
        query.set('period', period);
        getOwnerOverview(query, request.signal)
            .then(({ data, trend }) => {
                if (request.signal.aborted) return;
                setError(null);
                setStatistics({ pharmacyId: pharmacy.id, period, trend, data });
            })
            .catch((exception) => { if (!request.signal.aborted) setError({ pharmacyId: pharmacy.id, message: exception.message }); });
        return () => request.abort();
    }, [pharmacy.id, period, revision]);

    useEffect(() => {
        const request = new AbortController();
        const query = new URLSearchParams({ pharmacy_id: pharmacy.id });

        if (pharmacy.status === 'active') {
            query.set('per_page', '5');
            listReservations(true, query, request.signal)
                .then(({ data }) => { if (!request.signal.aborted) setActivity({ pharmacyId: pharmacy.id, data }); })
                .catch((exception) => { if (!request.signal.aborted) setActivity({ pharmacyId: pharmacy.id, error: exception.message }); });
        }
        return () => request.abort();
    }, [pharmacy.id, pharmacy.status, revision]);

    const overview = statistics?.pharmacyId === pharmacy.id ? statistics : null;
    const counts = overview?.data;
    const trend = overview?.period === period ? overview.trend : null;
    const recent = activity?.pharmacyId === pharmacy.id ? activity.data : null;
    const recentError = activity?.pharmacyId === pharmacy.id ? activity.error : '';
    const overviewError = error?.pharmacyId === pharmacy.id ? error.message : '';
    const excluded = trend?.reduce((sum, point) => sum + point.excluded_from_profit, 0) ?? 0;
    const completed = trend?.reduce((sum, point) => sum + point.completed_reservations, 0) ?? 0;
    const profit = completed > 0 && excluded === completed ? null
        : trend?.map(({ date, gross_profit }) => ({ date, total: gross_profit === null ? null : Math.round(Number(gross_profit) * 1000) }));
    const note = excluded ? excluded.toLocaleString() + (excluded === 1 ? ' completed reservation is excluded' : ' completed reservations are excluded')
        + ' because JOD sales or purchase costs are unavailable.' : '';
    const periodLabel = period === 'all' ? 'All time' : 'last ' + period + ' days';
    const alerts = [
        { href: '#pharmacies', title: 'Waiting for admin approval', icon: 'pharmacies', count: pharmacy.status === 'pending' ? 1 : 0 },
        { href: '#awaiting-response', title: 'Pending reservations needing a response', icon: 'reservations', count: counts?.awaiting_response },
        { href: '#deadline', title: 'Reservations nearing deadlines', description: 'Due within 60 minutes', icon: 'reservations', count: counts?.upcoming_reservations },
        { href: '#low', title: 'Low stock', icon: 'inventory', count: counts?.low_stock_listings },
        { href: '#expiring', title: 'Expiring batches', description: 'Within 30 days', icon: 'expiry', count: counts?.expiring_batches },
    ].filter(alert => alert.count > 0);

    return <div className="overview-grid owner-dashboard-grid">
        <section className="overview-main" aria-labelledby="owner-dashboard-heading">
            <Notice error>{overviewError}</Notice>
            <div className="stats-grid owner-overview-grid" aria-busy={!counts && !overviewError}>
                {cards.map(([view, title, field, icon]) => <button type="button" className="stat stat-link"
                    key={view} onClick={() => onOpen(view)}>
                    <span className="stat-icon"><Icon name={icon} /></span>
                    <div><p>{title}</p><strong>{counts?.[field]?.toLocaleString() ?? '—'}</strong></div>
                </button>)}
            </div>
            <DashboardTrend counts={trend?.map(({ date, completed_reservations }) => ({ date, total: completed_reservations }))}
                revenue={profit} scope={pharmacy.name_en} note={note}
                period={period} periodLabel={periodLabel} onPeriodChange={onPeriodChange} chart={chart} onChartChange={onChartChange} labels={ownerLabels} />
        </section>
        <JordanMap {...mapProps} />
        <section className="panel attention-panel" aria-labelledby="owner-attention-heading">
            <header className="panel-header"><div><h2 id="owner-attention-heading">Needs attention</h2><p>{pharmacy.name_en}</p></div></header>
            {alerts.length ? <div className="attention-links" aria-live="polite">
                {alerts.map(({ href, title, description, icon, count }) => <a href={href} key={href}>
                    <Icon name={icon} />
                    <div><strong>{title}</strong>{description && <p>{description}</p>}</div>
                    <span className="attention-count">{count.toLocaleString()}</span><Icon name="arrow" size={16} />
                </a>)}
            </div> : <div className="owner-attention-state" role="status">
                {overviewError ? 'Alerts are unavailable.' : !counts ? 'Loading alerts…'
                    : <><span className="stat-icon"><Icon name="check" /></span><div><strong>All clear</strong><p>Nothing needs action for this pharmacy.</p></div></>}
            </div>}
        </section>
        <section className="panel owner-recent" aria-labelledby="owner-recent-heading">
            <header className="panel-header"><div><h2 id="owner-recent-heading">Recent reservations</h2><p>Latest activity for {pharmacy.name_en}</p></div>
                <button className="button secondary" type="button" onClick={() => onOpen('reservations')}>View all <Icon name="arrow" size={16} /></button>
            </header>
            <Notice error>{recentError}</Notice>
            {pharmacy.status === 'active' && !recent && !recentError && <p className="owner-recent-empty" role="status">Loading reservations…</p>}
            {(pharmacy.status !== 'active' || recent?.length === 0) && <p className="owner-recent-empty">
                {pharmacy.status === 'pending' ? 'Customers can reserve after this pharmacy is approved.'
                    : pharmacy.status === 'suspended' ? 'View all to review this pharmacy’s reservation history.' : 'No reservations yet.'}
            </p>}
            {recent?.length > 0 && <div className="table-scroll"><table>
                <thead><tr><th scope="col">Reservation</th><th scope="col" className="table-cell-centered">Status</th><th scope="col">Last updated</th><th scope="col" className="table-action-column">Details</th></tr></thead>
                <tbody>{recent.map((reservation) => <tr key={reservation.id}>
                    <td><strong>{reservation.code}</strong></td><td><Status status={reservation.status} /></td>
                    <td>{formatReservationTime(reservation.status_changed_at)}</td>
                    <td className="table-action-column"><TableAction icon="view" label={'View details for reservation ' + reservation.code} onClick={() => setSelected(reservation)} /></td>
                </tr>)}</tbody>
            </table></div>}
        </section>
        {selected?.pharmacy.id === pharmacy.id && <ReservationDetails reservation={selected} ownerView onClose={() => setSelected(null)}
            onUpdated={() => setRevision((value) => value + 1)} />}
    </div>;
}
