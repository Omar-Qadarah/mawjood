const dayLabel = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });

const monthLabel = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' });

const rangeLabel = (start, end) => start.getTime() === end.getTime() ? dateLabel.format(start) : dateLabel.formatRange(start, end);

const money = new Intl.NumberFormat('en-JO', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const formatProfit = (fils) => money.format(fils / 1000);

const adminLabels = {
    money: { option: 'Profit', title: 'Platform profit', description: 'Service fees from completed reservations', axis: 'Service fees in JOD' },
    count: { value: 'pharmacies', option: 'Pharmacies', title: 'Pharmacy registrations', description: 'New listings', singular: 'new pharmacy', plural: 'new pharmacies', axis: 'Pharmacy registrations' },
};

export function DashboardTrend({ counts, revenue, scope, period, periodLabel, onPeriodChange, chart, onChartChange, labels = adminLabels, note }) {
    const isProfit = chart === 'profit';
    const series = isProfit ? revenue : counts;
    const { title, description, axis } = isProfit ? labels.money : labels.count;
    const countLabel = (value) => value === 1 ? labels.count.singular : labels.count.plural;
    const data = series ?? [];
    const formatValue = (value) => isProfit ? formatProfit(value) : value.toLocaleString();
    const describeValue = (value) => value === null ? 'Unavailable' : formatValue(value) + (isProfit ? ' JOD' : ' ' + countLabel(value));
    const total = data.reduce((sum, day) => sum + day.total, 0);
    const allTime = period === 'all';
    const groupSize = period === '30' ? 5 : 1;
    const bucket = allTime ? 'month' : period === '30' ? 'five-day period' : 'day';
    const columns = [];
    for (let index = 0; index < data.length; index += groupSize) {
        const group = data.slice(index, index + groupSize);
        const start = new Date(group[0].date + 'T00:00:00Z');
        const end = new Date(group.at(-1).date + 'T00:00:00Z');
        const dates = allTime ? monthLabel.format(start) : rangeLabel(start, end);
        columns.push({
            key: group[0].date,
            label: period === '7' ? dayLabel.format(start) : dates,
            dates,
            count: group.some(day => day.total !== null) ? group.reduce((sum, day) => sum + day.total, 0) : null,
        });
    }
    const highest = Math.max(0, ...columns.map(column => column.count ?? 0));
    const lowest = Math.min(0, ...columns.map(column => column.count ?? 0));
    const above = lowest === 0 ? 4 : highest === 0 ? 0 : Math.max(1, Math.min(3, Math.round(4 * highest / (highest - lowest))));
    const below = 4 - above;
    const interval = Math.ceil(Math.max(above ? highest / above : 0, below ? -lowest / below : 0, isProfit ? 250 : 1));
    const scale = interval * 4;
    const top = interval * above;
    const ticks = Array.from({ length: 5 }, (_, index) => top - interval * index);

    return <section className="panel trend-panel" aria-labelledby="trend-heading">
        <header className="panel-header">
            <div><h2 id="trend-heading">{title}</h2>
                <p>{description} · {scope} · {periodLabel}</p></div>
            <div className="trend-toolbar">
                <select aria-label="Dashboard chart" value={chart} onChange={(event) => onChartChange(event.target.value)}>
                    <option value="profit">{labels.money.option}</option>
                    <option value={labels.count.value}>{labels.count.option}</option>
                </select>
                <select aria-label="Chart period" value={period} onChange={(event) => onPeriodChange(event.target.value)}>
                    <option value={7}>7 days</option>
                    <option value={30}>30 days</option>
                    <option value="all">All time</option>
                </select>
            </div>
        </header>
        <div className="trend-body">
            <div className="trend-summary" aria-live="polite">
                <strong className="trend-total">{series ? formatValue(total) : '—'}</strong>
                <span>{isProfit ? 'JOD' : countLabel(total)}</span>
            </div>
            {isProfit && note && <p className="trend-note">{note}</p>}
            <div className={'trend-plot' + (period === '7' ? '' : ' trend-plot-grouped') + (allTime ? ' trend-plot-monthly' : '')}>
                <div className="trend-axis" aria-hidden="true">{ticks.map(tick => <span key={tick}>{formatValue(tick)}</span>)}</div>
                <div className="trend-gridlines" aria-hidden="true">{ticks.map(tick => <span key={tick} className={tick === 0 ? 'trend-zero-line' : undefined} />)}</div>
                <div className="trend-chart" role="group" aria-label={axis + ' per ' + bucket}
                    style={{ '--chart-columns': (allTime ? Math.max(1, columns.length) : Math.ceil(Number(period) / groupSize)) }}>
                    {columns.map(({ key, label, dates, count }) => <div className="trend-column" key={key} title={dates + ' · ' + describeValue(count)}>
                        <div className="trend-track">{count !== null && <span className={count < 0 ? 'trend-negative' : undefined}
                            style={{ top: ((top - Math.max(0, count)) / scale * 100) + '%', height: (Math.abs(count) / scale * 100) + '%' }} />}</div>
                        <span className="trend-label" aria-hidden="true">{label}</span>
                        <span className="sr-only">{dates}: {describeValue(count)}</span>
                    </div>)}
                </div>
            </div>
        </div>
    </section>;
}
