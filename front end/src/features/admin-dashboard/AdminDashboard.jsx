import { groupDashboardRows } from '../dashboard/dashboardData.js';
import DashboardPeriod from '../dashboard/DashboardPeriod.jsx';
import Count from '../dashboard/MetricCount';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { FinanceChart, MoneyCard as FinanceCard } from '../dashboard/DashboardFinance.jsx';
import { financialSummary } from '../dashboard/dashboardData.js';
import DashboardCardEditor from '../dashboard/DashboardCardEditor.jsx';
import { lazy, memo, useMemo, useId, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerFloatingToolbar from '../../components/layout/OwnerFloatingToolbar.jsx';
import Icon from '../dashboard/DashboardIcon.jsx';
import DashboardLazyCard from '../dashboard/DashboardLazyCard.jsx';
import useDashboardLayout from '../dashboard/useDashboardLayout.js';
import useAdminDashboard from './adminDashboardApi.js';
import AdminDashboardReviewQueue from './AdminDashboardReviewQueue.jsx';
import { adminBoard, cards, destinationFilters, governorates, kinds, metrics } from './dashboardConfig.js';
import '../dashboard/dashboard.css';
import './adminDashboard.css';

const MetricCount = memo(Count);
const MoneyCard = memo(FinanceCard);
const DashboardIcon = memo(Icon);
const Chart = lazy(() => import('../dashboard/DashboardChart.jsx'));
const Circular = lazy(() => import('./AdminCircularChart.jsx'));
const JordanMap = lazy(() => import('./AdminDashboardMap.jsx'));
const metricIcons = { pending: 'requests', active: 'pharmacies', completed: 'checkCircle', newPharmacies: 'pharmacies', bookingCustomers: 'customers', nearDeadlines: 'clock' };

export default function AdminDashboard({ header, language, filters, navigate, updateFilters, sidebarId }) {
    const rtl = language === 'ar';
    const t = (ar, en) => rtl ? ar : en;
    const local = pair => pair[rtl ? 0 : 1];
    const number = useMemo(() => new Intl.NumberFormat(rtl ? 'ar-JO' : 'en'), [rtl]);
    const money = new Intl.NumberFormat(t('ar-JO', 'en-JO'), { style: 'currency', currency: 'JOD', currencyDisplay: 'code' });
    const calendar = new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' });
    const day = value => calendar.format(new Date(value + 'T12:00:00Z'));
    const submitted = new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'Asia/Amman' });
    const pending = t('جارٍ تحميل بيانات لوحة المعلومات…', 'Loading dashboard data…');
    const region = Object.hasOwn(governorates, filters.governorate ?? '') ? filters.governorate : '';
    const custom = [filters.from, filters.to].every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)));
    const period = custom ? undefined : ['7', '30', 'all'].includes(filters.period) ? filters.period : '7';
    const group = period !== 'all' && ['week', 'month'].includes(filters.group) ? filters.group : undefined;
    const range = custom ? { from: filters.from, to: filters.to, group } : { period, group };
    const [editing, setEditing] = useState(false);
    const [mapRevenue, setMapRevenue] = useState(false);
    const [revision, setRevision] = useState(0);
    const result = useAdminDashboard(region, range, revision);
    const data = result.data;
    const board = useDashboardLayout(editing, rtl, adminBoard, data?.review_queue?.length);
    const { layout } = board;
    const unavailable = !data || result.refreshing || Boolean(result.error);
    const displayedRegion = data ? data.scope.governorate : region;
    const monthly = data?.series_granularity === 'month' || group === 'month';
    const chartDate = monthly
        ? new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { month: 'short', year: 'numeric', timeZone: 'UTC' })
        : calendar;
    const picker = useRef(null);
    const pickerId = useId();
    const name = displayedRegion ? local(governorates[displayedRegion]) : t('جميع المحافظات', 'All governorates');
    const loadingCard = <Skeleton variant="chart" label={pending} />;
    const chartRows = groupDashboardRows(data?.series.map(row => ({
        date: row.date, reservations: row.created_reservations, pickups: row.completed_reservations, revenue: Number(row.service_fee_revenue),
    })) ?? [], group);
    const finance = financialSummary(groupDashboardRows((data?.series ?? []).map(row => ({
        date: row.date, pickups: row.completed_reservations, sales: Number(row.sales),
        profits: row.gross_profit == null ? null : Number(row.gross_profit), excluded: row.excluded_from_profit,
    })), group));
    const periodLabel = data && !result.period ? day(data.scope.from) + ' – ' + day(data.scope.to) : result.period === 'all' ? t('كل الوقت', 'All time') :
        result.period === '30' ? t('آخر ٣٠ يومًا', 'Last 30 days') : t('آخر ٧ أيام', 'Last 7 days');
    const onRegion = governorate => updateFilters({ governorate, ...range });

    function go(card, id) {
        if (unavailable) return;
        navigate(metrics[card][1], destinationFilters(card, data.scope, id));
    }

    function chartCard(key, title) {
        const activity = key === 'activity';
        const type = layout.type[key];
        const circular = type === 'pie' || type === 'donut';
        const series = activity ? [
            { key: 'reservations', label: t('الحجوزات', 'Reservations') },
            { key: 'pickups', label: t('تم الاستلام', 'Picked up') },
        ] : [{ key: 'revenue', label: title }];
        const slices = activity ? [[t('تم الاستلام', 'Picked up'), data?.booking_cohort.completed ?? 0],
            [t('الحجوزات الأخرى', 'Other reservations'), data?.booking_cohort.other ?? 0]]
            : chartRows.filter(point => point.revenue > 0).map(point => [chartDate.format(new Date(point.date + 'T12:00:00Z')), point.revenue]);

        return <section className="overview-panel overview-trend" data-card={key} aria-label={title}>
            <header className="overview-panel-head">
                <div><h3>{title}</h3>{!activity && <p className="admin-dash-muted">{t('الدينار الأردني', 'Jordanian dinar')}</p>}</div>
                <select className="overview-period" aria-label={t('نوع الرسم', 'Chart type') + ' · ' + title} value={type}
                    onChange={event => board.commit({ ...layout, type: { ...layout.type, [key]: event.target.value } })}>
                    {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{local(label)}</option>)}
                </select>
            </header>
            {result.loading ? loadingCard : data && <DashboardLazyCard label={pending}>
                {circular ? <Circular key={type} slices={slices} kind={type} language={language} format={activity ? number.format : money.format} />
                    : <Chart key={type} type={type} language={language} rows={chartRows} series={series}
                        activity={activity} monetary={!activity} monthly={monthly} dashboardPalette />}
            </DashboardLazyCard>}
            {!activity && data && <div className="overview-trend-summary">{t('إجمالي الفترة', 'Period total')} <b><bdi>{money.format(data.metrics.service_fee_revenue)}</bdi></b></div>}
        </section>;
    }

    function cardContent(key) {
        const title = local(cards[key]);
        if (key === 'salesTotal' || key === 'grossProfit' || key === 'fees') return <MoneyCard loading={result.loading} name={key} title={title} language={language}
            value={data ? (key === 'fees' ? data.metrics.service_fee_revenue : finance[key]) : null} caption={periodLabel}
            partial={key === 'grossProfit' && finance.excluded > 0} />;
        if (key === 'financial') return <FinanceChart title={title} language={language} board={board} summary={finance}
            monthly={monthly} loading={result.loading} error={!data && result.error} />;
        if (Object.hasOwn(metrics, key)) {
            const [field, destination] = metrics[key];
            const Tag = destination ? 'button' : 'div';
            const props = destination ? { type: 'button', disabled: editing || unavailable, onClick: () => go(key) } : {};
            return <Tag className="overview-metric" data-card={key} {...props}>
                <AdminIcon name={metricIcons[key]} /><span>{title}</span>
                <strong>{result.loading ? <Skeleton variant="compact" label={pending} /> : data ? <MetricCount value={data.metrics[field]} format={number.format} /> : '—'}</strong>
                {key === 'nearDeadlines' && <small>{t('خلال ٦٠ دقيقة', 'Within 60 minutes')}</small>}
            </Tag>;
        }
        if (key === 'jordanMap') return <section className="overview-panel overview-map" data-card={key} aria-label={title}>
            {result.loading ? loadingCard : data && <DashboardLazyCard label={pending}>
                <JordanMap language={language} region={region} onSelect={onRegion} data={data} profit={mapRevenue} formatMoney={money.format} formatNumber={number.format} />
            </DashboardLazyCard>}
        </section>;
        if (key === 'upNext') return <section className="overview-panel" data-card={key} aria-label={title}>
            <header className="overview-panel-head"><h3>{title}</h3>
                <button type="button" className="admin-outline" disabled={editing || unavailable} onClick={() => go('pending')}>{t('عرض كل الطلبات', 'View all requests')}</button>
            </header>
            {result.loading ? <Skeleton variant="notification" count={3} label={pending} /> : data && <AdminDashboardReviewQueue rows={data.review_queue} language={language}
                formatDate={submitted.format} disabled={editing || unavailable} onSelect={id => go('pending', id)} />}
        </section>;
        return chartCard(key, title);
    }

    return <main className="admin-panel admin-dashboard" data-revenue-map={mapRevenue || undefined} aria-labelledby="admin-page-title">
        <header className="admin-header admin-dash-header">
            {header(<>
                <button type="button" className="admin-outline" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                    <DashboardIcon name="edit" />{editing ? t('تم', 'Done') : t('تعديل البطاقات', 'Edit cards')}
                </button>
                {editing && <button type="button" className="admin-outline" onClick={() => picker.current.showModal()}>
                    <DashboardIcon name="add" />{t('إظهار بطاقة', 'Show card')}
                </button>}
            </>)}
        </header>

        <div className="admin-dash-content">
            <div className="admin-dash-context">
                <DashboardPeriod language={language} value={range} preset="30" onChange={next => updateFilters({ governorate: region, ...next })} />
                {!layout.hidden.includes('jordanMap') && <label className="admin-map-mode">{t('الخريطة', 'Map')}
                    <select className="overview-period" aria-label={t('وضع الخريطة', 'Map mode')}
                        value={mapRevenue ? 'revenue' : 'overview'} onChange={event => setMapRevenue(event.target.value === 'revenue')}>
                        <option value="overview">{t('الحجوزات', 'Reservations')}</option>
                        <option value="revenue">{t('الإيرادات', 'Revenue')}</option>
                    </select>
                </label>}
                <div className="admin-dash-scope"><strong>{name}</strong>
                    {data && <span role="status">{result.refreshing ? t('جارٍ التحديث…', 'Updating…')
                        : data.scope.from ? day(data.scope.from) + ' – ' + day(data.scope.to) : periodLabel}</span>}
                    {region && <button type="button" className="admin-outline" onClick={() => onRegion('')}>{t('عرض الكل', 'Show all')}</button>}
                </div>
            </div>
            {result.error && <p className="dashboard-notice"><Toast error>{data ? t('تعذّر التحديث. تظهر آخر بيانات تم تحميلها.', 'Update failed. Showing the last loaded data.') : t('تعذّر تحميل بيانات اللوحة.', 'Dashboard data could not load.')}</Toast>
                <button className="admin-outline" type="button" onClick={() => setRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
            </p>}
            {editing && <div className="overview-arrange-tools" role="group" aria-label={t('ترتيب البطاقات', 'Arrange cards')}>
                <button type="button" className="admin-outline" onClick={board.auto}>{t('ترتيب تلقائي', 'Auto arrange')}</button>
                <button type="button" className="admin-outline" onClick={board.undo} disabled={!board.canUndo}>{t('تراجع', 'Undo')}</button>
                <button type="button" className="admin-outline" onClick={board.redo} disabled={!board.canRedo}>{t('إعادة', 'Redo')}</button>
                <button type="button" className="admin-outline" onClick={board.reset}>{t('الترتيب الافتراضي', 'Reset layout')}</button>
            </div>}
            <dialog className="overview-card-picker" ref={picker} aria-labelledby={pickerId} onClick={event => { if (event.target === picker.current) picker.current.close(); }}>
                <header className="overview-panel-head"><h3 id={pickerId}>{t('البطاقات المخفية', 'Hidden cards')}</h3>
                    <button type="button" className="admin-outline" onClick={() => picker.current.close()}>{t('إغلاق', 'Close')}</button>
                </header>
                <div data-card-picker-list>{layout.hidden.length ? layout.hidden.map(key => <button type="button" key={key} onClick={() => {
                    board.commit({ ...layout, hidden: layout.hidden.filter(card => card !== key) });
                    picker.current.close();
                }}>{local(cards[key])}<DashboardIcon name="add" /></button>) : <p className="overview-empty">{t('جميع البطاقات ظاهرة.', 'All cards are visible.')}</p>}</div>
            </dialog>
            <div className="overview-board" ref={board.board} data-editing={editing || undefined}
                aria-busy={result.loading || result.refreshing || undefined} style={{ '--board-height': board.measured.width ? board.height + 'px' : '360px' }}>
                {board.measured.width > 0 ? layout.order.filter(key => board.packed[key]).map(key => {
                    const moving = board.drag?.key === key;
                    const item = moving ? board.drag : board.packed[key];
                    return <div key={key} className="overview-card-shell" data-card-shell={key} data-custom-height={!adminBoard.metricKeys.includes(key) || undefined}
                        data-dragging={moving && item.side === 'drag' || undefined} data-resizing={moving && item.side !== 'drag' || undefined}
                        style={{ '--slot-left': item.x + 'px', '--slot-top': item.y + 'px', '--slot-width': item.w + 'px', '--slot-height': item.h + 'px' }}>
                        {cardContent(key)}
                        {editing && <DashboardCardEditor board={board} cardKey={key} label={local(cards[key])} item={item} rtl={rtl} t={t} />}
                    </div>;
                }) : loadingCard}
                {board.drag?.inline?.line != null && <span className="overview-snap-guide" data-guide="inline" style={{ insetInlineStart: board.drag.inline.line, height: board.height }} />}
                {board.drag?.block?.line != null && <span className="overview-snap-guide" data-guide="block" style={{ top: board.drag.block.line }} />}
            </div>
            {layout.hidden.length === layout.order.length && <p className="overview-empty">{t('أظهر البطاقات من وضع التعديل.', 'Choose Edit cards to show cards.')}</p>}
        </div>
        <OwnerFloatingToolbar language={language} activePage="admin-dashboard" toolbarVariant="admin" onNavigate={navigate} sidebarId={sidebarId}
            shortcutState={{
                editCards: { pressed: editing, label: editing ? ['تم', 'Done'] : undefined },
                showCards: { visible: editing },
            }}
            onShortcut={action => { if (action === 'editCards') setEditing(value => !value); if (action === 'showCards') picker.current.showModal(); }}
            searchEndpoint="/admin/quick-search" onSearchSelect={item => navigate(item.section, { id: item.id })} />
    </main>;
}
