import { useEffect, useState } from 'react';
import { getAdminOverview } from '../services/dashboard';
import { getPharmacySites } from '../services/pharmacies';
import { activityLabel, activityTime } from './activityFormat';
import { DashboardTrend, formatProfit } from './DashboardTrend';
import { JordanMap } from './JordanMap';
import { ResetSortButton, sortRows, TableHead, useTableSort } from './TableSort';
import { Icon, Notice, Status } from './ui';

export default function Overview({ onDetails, refresh }) {
    const recentSort = useTableSort('recent-pharmacies', 'created_at', 'desc');
    const [summary, setSummary] = useState(null);
    const [sites, setSites] = useState(null);
    const [governorate, setGovernorate] = useState('');
    const [period, setPeriod] = useState('7');
    const [chart, setChart] = useState('profit');
    const [summaryError, setSummaryError] = useState('');
    const [sitesError, setSitesError] = useState('');

    useEffect(() => {
        let current = true;
        setSummaryError('');
        setSitesError('');
        getAdminOverview().then((next) => { if (current) setSummary(next); })
            .catch((exception) => { if (current) setSummaryError(exception.message); });
        getPharmacySites().then((next) => { if (current) setSites(next.data); })
            .catch((exception) => { if (current) setSitesError(exception.message); });
        return () => { current = false; };
    }, [refresh]);

    const trends = governorate ? summary?.trends_by_governorate[governorate] : summary;
    const periodLabel = period === 'all' ? 'All time' : 'Last ' + period + ' days';
    const selectSeries = (scope, key) => period === 'all' ? scope?.all_time[key] : scope?.[key].slice(-Number(period));
    const registrations = selectSeries(trends, 'registrations');
    const revenue = selectSeries(trends, 'service_fee_revenue')
        ?.map(day => ({ ...day, total: Math.round(Number(day.total) * 1000) }));
    const sum = (series) => series?.reduce((total, day) => total + day.total, 0);
    const profit = sum(revenue);
    const completed = sum(selectSeries(trends, 'completed_reservations'));
    const completedByGovernorate = Object.fromEntries(Object.entries(summary?.trends_by_governorate ?? {})
        .map(([name, region]) => [name, sum(selectSeries(region, 'completed_reservations'))]));
    const regionQuery = governorate ? new URLSearchParams({ governorate }).toString() : '';
    const stats = [
        ['New pharmacies', sum(registrations)?.toLocaleString(), 'pharmacies', '#pharmacies' + (regionQuery ? '?' + regionQuery : '')],
        ['Profit', profit === undefined ? undefined : formatProfit(profit), 'profit'],
        ['Completed reservations', completed?.toLocaleString(), 'reservations',
            '#reservations?status=completed' + (regionQuery ? '&' + regionQuery : '')],
    ];
    const statuses = ['active', 'pending', 'suspended'];
    const total = summary?.counts.total ?? 0;
    const activeShare = total ? (summary.counts.active / total) * 100 : 0;
    let recentPharmacyMessage = 'Loading pharmacies…';
    if (summaryError) recentPharmacyMessage = 'Recently added pharmacies could not be loaded.';
    else if (summary) recentPharmacyMessage = 'No pharmacies have been added yet.';

    return <section>
        <div className="page-heading"><div><h1>Dashboard</h1><p>Pharmacy network and customer activity</p></div>
            <a className="button secondary" href="#pharmacies">Manage pharmacies <Icon name="arrow" /></a></div>
        <Notice error>{summaryError || sitesError}</Notice>
        <div className="overview-grid">
            <div className="overview-main">
                <section className="overview-insights" aria-label="Period insights" aria-live="polite">
                    <p className="insights-period">{governorate || 'All Jordan'} · {periodLabel}</p>
                    <div className="stats-grid">{stats.map(([title, value, icon, href]) => {
                        const Card = href ? 'a' : 'div';

                        return <Card className={'stat' + (href ? ' stat-link' : '')} key={title} href={href}>
                            <span className="stat-icon"><Icon name={icon} /></span>
                            <div><p>{title}</p><strong>{value ?? '—'}</strong>{icon === 'profit' && <small className="stat-unit">JOD</small>}</div>
                        </Card>;
                    })}</div>
                </section>
                <DashboardTrend counts={registrations} revenue={revenue} scope={governorate || 'All Jordan'}
                    period={period} periodLabel={periodLabel} onPeriodChange={setPeriod} chart={chart} onChartChange={setChart} />
            </div>
            <JordanMap sites={sites} customers={trends?.reserving_customers?.[period]} completed={completed}
                completedByGovernorate={completedByGovernorate} periodLabel={periodLabel} selected={governorate} onSelect={setGovernorate} />
            <section className="panel recent-panel"><header className="panel-header"><div><h2>Recently added pharmacies</h2><p>Latest records in the directory</p></div>
                <div className="table-controls">
                    <ResetSortButton sort={recentSort} small />
                    <a className="text-button" href="#pharmacies">View all</a>
                </div></header>
                <div className="table-scroll"><table><TableHead columns={[["Pharmacy","name_en"],["Added","created_at"],["Status","status","table-cell-centered"]]} sort={recentSort} />
                    <tbody>{summary?.recent_pharmacies.length ? sortRows(summary.recent_pharmacies, recentSort, (row, key) => row[key]).map((pharmacy) => <tr key={pharmacy.id}>
                        <td><button className="text-button" onClick={() => onDetails('pharmacies', pharmacy.id)}>{pharmacy.name_en}</button></td>
                        <td>{new Date(pharmacy.created_at).toLocaleDateString()}</td><td><Status status={pharmacy.status} /></td>
                    </tr>) : <tr><td className="empty" colSpan="3">{recentPharmacyMessage}</td></tr>}</tbody>
                </table></div>
            </section>
            <section className="panel status-panel" aria-labelledby="pharmacy-status-heading">
                <header className="panel-header"><h2 id="pharmacy-status-heading">Pharmacy status</h2></header>
                <div className="status-layout">
                    <div className="status-overview">
                        <div className="status-totals">
                            <div><strong>{summary ? total : '—'}</strong><span>Total pharmacies</span></div>
                            <div><strong>{summary && total ? Math.round(activeShare) + '%' : '—'}</strong><span>Active share</span></div>
                        </div>
                        <div className="status-distribution" aria-hidden="true">
                            {statuses.map(status => <span key={status} className={'status-color-' + status}
                                style={{ flexGrow: summary?.counts[status] ?? 0 }} />)}
                        </div>
                    </div>
                    <ul className="status-breakdown">
                        {statuses.map(status => <li key={status}>
                            <a href={'#pharmacies?status=' + status}>
                                <span className={'status-dot status-color-' + status} aria-hidden="true" />
                                <span className="status-name">{status}</span>
                                <strong>{summary ? summary.counts[status] : '—'}</strong>
                                <Icon name="arrow" size={16} />
                            </a>
                        </li>)}
                    </ul>
                </div>
            </section>
            <section className="panel attention-panel" aria-labelledby="attention-heading">
                <header className="panel-header"><h2 id="attention-heading">Needs attention</h2></header>
                <div className="attention-links">
                    <a href="#pharmacies?status=pending"><Icon name="pharmacies" />
                        <div><strong>Pending pharmacy approvals</strong></div>
                        <span className="attention-count">{summary?.counts.pending ?? '—'}</span><Icon name="arrow" size={16} />
                    </a>
                    <a href="#reservations?deadline=upcoming"><Icon name="reservations" />
                        <div><strong>Reservations nearing deadlines</strong><p>Due within 60 minutes</p></div>
                        <span className="attention-count">{summary?.upcoming_reservations_count ?? '—'}</span><Icon name="arrow" size={16} />
                    </a>
                </div>
            </section>
            <section className="panel activity-panel"><header className="panel-header"><div><h2>Recent updates</h2><p>Latest pharmacy changes</p></div>
                <a className="text-button" href="#activity">View log</a>
            </header>
                {summary?.recent_activity.length ? <ul className="activity-list">{summary.recent_activity.map((event) => <li key={event.id}>
                    <div>{event.subject_available
                        ? <button className="text-button" type="button" onClick={() => onDetails('pharmacies', event.subject_id)}>{event.subject_name}</button>
                        : <strong>{event.subject_name}</strong>}<small>{activityLabel(event.action)} · {event.actor} · {activityTime(event.created_at)}</small></div>
                    {event.status && <Status status={event.status} />}
                </li>)}</ul> : <p className="empty">{summary ? 'No pharmacy updates yet.' : 'Loading activity…'}</p>}
            </section>
        </div>
    </section>;
}
