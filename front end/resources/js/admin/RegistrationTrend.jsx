import { useState } from 'react';

const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const rangeLabel = (start, end) => start.getTime() === end.getTime() ? dateLabel.format(start) : dateLabel.formatRange(start, end);

const money = new Intl.NumberFormat('en-JO', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function RegistrationTrend({ registrations, revenue, governorate }) {
    const [chart, setChart] = useState('profit');
    const [days, setDays] = useState(7);
    const isProfit = chart === 'profit';
    const series = isProfit ? revenue : registrations;
    const data = series?.slice(-days).map(day => ({
        ...day, total: isProfit ? Math.round(Number(day.total) * 1000) : day.total,
    })) ?? [];
    const formatValue = (value) => isProfit ? money.format(value / 1000) : value.toLocaleString();
    const describeValue = (value) => formatValue(value) + (isProfit ? ' JOD' : (value === 1 ? ' registration' : ' registrations'));
    const total = data.reduce((sum, day) => sum + day.total, 0);
    const groupSize = days === 30 ? 5 : 1;
    const columns = [];
    for (let index = 0; index < data.length; index += groupSize) {
        const group = data.slice(index, index + groupSize);
        const start = new Date(group[0].date + 'T00:00:00Z');
        const end = new Date(group.at(-1).date + 'T00:00:00Z');
        columns.push({
            key: group[0].date,
            label: days === 7 ? dayLabel.format(start) : rangeLabel(start, end),
            dates: rangeLabel(start, end),
            count: group.reduce((sum, day) => sum + day.total, 0),
        });
    }
    const peak = Math.max(isProfit ? 1000 : 1, ...columns.map(column => column.count));
    const interval = Math.ceil(peak / 4);
    const scale = interval * 4;
    const ticks = [scale, interval * 3, interval * 2, interval, 0];

    return <section className="panel trend-panel" aria-labelledby="trend-heading">
        <header className="panel-header">
            <div><h2 id="trend-heading">{isProfit ? 'Platform profit' : 'Pharmacy registrations'}</h2>
                <p>{isProfit ? 'Service fees from completed reservations' : 'New listings'} · {governorate || 'All Jordan'} · last {days} days</p></div>
            <div className="trend-toolbar">
                <select aria-label="Dashboard chart" value={chart} onChange={(event) => setChart(event.target.value)}>
                    <option value="profit">Profit</option>
                    <option value="pharmacies">Pharmacies</option>
                </select>
                <select aria-label="Chart period" value={days} onChange={(event) => setDays(Number(event.target.value))}>
                    <option value={7}>7 days</option>
                    <option value={30}>30 days</option>
                </select>
            </div>
        </header>
        <div className="trend-body">
            <div className="trend-summary" aria-live="polite">
                <strong className="trend-total">{series ? formatValue(total) : '—'}</strong>
                <span>{isProfit ? 'JOD' : (total === 1 ? 'new pharmacy' : 'new pharmacies')}</span>
            </div>
            <div className={days === 30 ? "trend-plot trend-plot-grouped" : "trend-plot"}>
                <div className="trend-axis" aria-hidden="true">{ticks.map(tick => <span key={tick}>{formatValue(tick)}</span>)}</div>
                <div className="trend-gridlines" aria-hidden="true">{ticks.map(tick => <span key={tick} />)}</div>
                <div className="trend-chart" role="group" aria-label={(isProfit ? 'Service fees in JOD' : 'Pharmacy registrations') + (days === 30 ? ' per five-day period' : ' per day')}
                    style={{ '--chart-columns': Math.ceil(days / groupSize) }}>
                    {columns.map(({ key, label, dates, count }) => <div className="trend-column" key={key} title={dates + ' · ' + describeValue(count)}>
                        <div className="trend-track"><span style={{ height: (count / scale * 100) + '%' }} /></div>
                        <span className="trend-label" aria-hidden="true">{label}</span>
                        <span className="sr-only">{dates}: {describeValue(count)}</span>
                    </div>)}
                </div>
            </div>
        </div>
    </section>;
}
