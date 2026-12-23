import DashboardPeriod from './DashboardPeriod.jsx';
import MetricCount from './MetricCount';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import DashboardCardEditor from './DashboardCardEditor.jsx';
import { lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import { FinanceChart, MoneyCard } from './DashboardFinance.jsx';
import { cards, groupDashboardRows, dashboardTotals, financialSummary, kinds, metricKeys, regionKey, regions } from './dashboardData.js';
import useDashboardApi from './dashboardApi.js';
import useDashboardLayout from './useDashboardLayout.js';
import DashboardLazyCard from './DashboardLazyCard.jsx';
import DashboardIcon from './DashboardIcon.jsx';
import './dashboard.css';

const Chart = lazy(() => import('./DashboardChart.jsx'));
const JordanMap = lazy(() => import('./DashboardMap.jsx'));

export default function OwnerDashboard({
    language, theme, live, pharmacies, activePharmacy, onPharmacyChange, sitesLoading, sitesError, revision,
    onLanguage, onTheme, onToday, shortcut, records, onRetrySites, onOpenPharmacies,
}) {
    const rtl = language === 'ar';
    const t = (ar, en) => rtl ? ar : en;
    const translate = names => names[rtl ? 0 : 1];
    const number = new Intl.NumberFormat(rtl ? 'ar-JO' : 'en');
    const [editing, setEditing] = useState(false);
    const [region, setRegion] = useState('');
    const [range, setRange] = useState({ period: '7' });
    const { period, from, to } = range;
    const monthly = period === 'all';
    const [retried, retry] = useState(0);
    const picker = useRef(null);
    const map = useRef(null);
    const pickerTitle = useId();
    const result = useDashboardApi(live, pharmacies, activePharmacy, !sitesLoading && !sitesError, revision + retried, range);
    const availableSites = pharmacies.filter(site => !activePharmacy || String(site.id) === String(activePharmacy));
    const previewRows = useMemo(() => live ? [] : pharmacies.map(site => {
        const items = records.filter(item => String(item.pharmacyId) === String(site.id));
        const series = Array.from({ length: 14 }, (_, index) => {
            const date = new Date(Date.UTC(2026, 11, index - 5)).toISOString().slice(0, 10);
            const day = items.filter(item => item.dateKey === date);
            const pickups = day.filter(item => item.state === 'completed');
            return { date, bookings: day.length, pickups: pickups.length, stock: day.filter(item => item.stockBlocked).length,
                sales: pickups.reduce((sum, item) => sum + Number(item.total), 0), profits: null, excluded: pickups.length };
        });
        return { id: site.id, dashboard: { series, queue: [], counts: { bookings: items.length,
            pending: items.filter(item => item.state === 'pending').length, pickups: items.filter(item => item.state === 'confirmed').length,
            pickedUp: items.filter(item => item.state === 'completed').length, stock: items.filter(item => item.stockBlocked).length } } };
    }), [live, pharmacies, records]);
    const rows = (live ? result.rows || [] : previewRows).filter(row => availableSites.some(site => String(site.id) === String(row.id)));
    const sitesInRegion = availableSites.filter(site => !region || regionKey(site.region || String(site.id).split('-')[0]) === region);
    const data = dashboardTotals(rows.filter(row => sitesInRegion.some(site => String(site.id) === String(row.id))));
    const board = useDashboardLayout(editing, rtl, undefined, data.queue.length);
    const { layout } = board;
    const finance = financialSummary(groupDashboardRows(monthly || from ? data.series : data.series.slice(-Number(period)), range.group));
    const periodLabel = from ? from + ' – ' + to : monthly ? t('جميع الأوقات', 'All time') : period === '7' ? t('آخر ٧ أيام', 'Last 7 days') : t('آخر ١٤ يومًا', 'Last 14 days');
    const periodControl = <DashboardPeriod language={language} value={range} onChange={setRange} preset="14" />;
    const counts = {};
    const siteRegions = {};
    for (const site of availableSites) {
        const key = regionKey(site.region || String(site.id).split('-')[0]);
        if (!key) continue;
        siteRegions[key] = (siteRegions[key] || 0) + 1;
        const siteCounts = rows.find(row => row.id === site.id)?.dashboard.counts;
        if (!siteCounts) continue;
        counts[key] ||= { bookings: 0, pickedUp: 0 };
        counts[key].bookings += siteCounts.bookings;
        counts[key].pickedUp += siteCounts.pickedUp;
    }
    const dateTime = new Intl.DateTimeFormat(rtl ? 'ar-JO' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Amman' });
    const activitySeries = [{ key: 'bookings', label: t('الحجوزات', 'Reservations') }, { key: 'pickups', label: t('تم الاستلام', 'Picked up') }];
    const chartKey = { sales: 'sales', profits: 'profits', pharmacyCount: 'pharmacies', bookingCount: 'bookings', pickupCount: 'pickups', stockIssues: 'stock' };
    const loading = sitesLoading || result.loading;
    const error = sitesError || result.error;
    const loadingLabel = t('جارٍ التحميل', 'Loading');

    useEffect(() => {
        if (!shortcut?.action) return;
        if (shortcut.action === 'editCards') setEditing(value => !value);
        if (shortcut.action === 'mapScope') {
            if (layout.hidden.includes('jordanMap')) board.commit({ ...layout, hidden: layout.hidden.filter(key => key !== 'jordanMap') });
            requestAnimationFrame(() => map.current?.scrollIntoView({ block: 'center' }));
        }
    }, [shortcut]);

    function cardContent(key) {
        const title = translate(cards[key]);
        if (key === 'salesTotal' || key === 'grossProfit') return <MoneyCard loading={loading} name={key} title={title} language={language}
            value={loading || error ? null : finance[key]} caption={periodLabel} partial={key === 'grossProfit' && finance.excluded > 0} />;
        if (key === 'financial') return <FinanceChart title={title} language={language} board={board} summary={finance}
            monthly={monthly || range.group === 'month'} loading={loading} error={error} />;
        if (metricKeys.includes(key)) {
            const tab = { pending: 'pending', pickups: 'confirmed', stock: 'blocked' }[key];
            const Tag = tab ? 'button' : 'div';
            return <Tag className="overview-metric" data-card={key} type={tab ? 'button' : undefined}
                onClick={tab ? () => onToday(tab, undefined, region) : undefined} disabled={tab ? editing : undefined}>
                <DashboardIcon name={key} /><span>{title}</span><strong>{loading ? <Skeleton variant="compact" label={loadingLabel} /> : error ? '—' : <MetricCount value={data.counts[key]} format={number.format} />}</strong>
            </Tag>;
        }
        if (key === 'jordanMap') return <section className="overview-panel overview-map" data-card={key} ref={map} aria-label={title}>
            <div className="overview-panel-head"><div><h3>{title}</h3><p>{t('صيدلياتي حسب المحافظة', 'My pharmacies by governorate')}</p></div></div>
            <DashboardLazyCard label={loadingLabel}><JordanMap language={language} selected={region} onSelect={setRegion} counts={counts} /></DashboardLazyCard>
        </section>;
        if (key === 'upNext') return <section className="overview-panel" data-card={key} aria-label={title}>
            <div className="overview-panel-head"><h3>{title}</h3><button className="today-outline" type="button" onClick={() => onToday('pending', undefined, region)}>{t('اليوم', 'Today')}</button></div>
            {data.queue.length ? data.queue.map(item => <button type="button" className="overview-entry" key={item.id} onClick={() => onToday(item.status, item.id, region)}>
                <span><strong><bdi>{item.code || '#' + item.id}</bdi>{item.medicine?.[language] && ' ' + item.medicine[language]}</strong>
                    <small>{item.status === 'pending' ? t('بانتظار الرد', 'Awaiting response') : t('مؤكد', 'Confirmed')}</small></span>
                <span>{item.stock_blocked ? t('مشكلة مخزون', 'Stock issue') : dateTime.format(new Date(item.deadline))}</span>
            </button>) : <p className="overview-empty">{loading ? <Skeleton variant="notification" count={2} label={loadingLabel} /> : error ? t('تعذّر تحميل الحجوزات.', 'Reservations could not load.') : t('لا توجد حجوزات قادمة.', 'No upcoming reservations.')}</p>}
        </section>;

        const activity = key === 'activity';
        const monetary = key === 'sales' || key === 'profits';
        const series = activity ? activitySeries : [{ key: chartKey[key], label: monetary ? t('د.أ', 'JOD') : title }];
        const plot = finance.points.map(point => ({ ...point, pharmacies: sitesInRegion.length }));
        const slices = key === 'pharmacyCount' ? Object.entries(siteRegions).filter(([item]) => !region || region === item).map(([item, count]) => [translate(regions[item]), count]) : undefined;
        return <section className={`overview-panel ${activity ? 'overview-trend' : 'overview-optional'}`} data-card={key} aria-label={title}>
            <div className="overview-panel-head">
                <h3>{title}</h3>
                <div className="overview-options">
                    <select className="overview-period" value={layout.type[key]} aria-label={t('نوع الرسم', 'Chart type') + ' · ' + title}
                        onChange={event => board.commit({ ...layout, type: { ...layout.type, [key]: event.target.value } })}>
                        {Object.entries(kinds).map(([type, label]) => <option key={type} value={type}>{translate(label)}</option>)}
                    </select>
                </div>
            </div>
            {!activity && <p className="overview-extra-chart">{key === 'pharmacyCount' ? t('العدد الحالي', 'Current count') : periodLabel}{monetary && t(' · د.أ', ' · JOD')}</p>}
            <DashboardLazyCard label={loadingLabel}>
                {error ? <p className="overview-empty">{t('بيانات الرسم غير متاحة حاليًا.', 'Chart data is currently unavailable.')}</p>
                    : loading ? <Skeleton variant="chart" label={loadingLabel} />
                    : <Chart key={layout.type[key] + region + period + activePharmacy} type={layout.type[key]} language={language} activity={activity} monetary={monetary} series={series} monthly={monthly || range.group === 'month'} rows={plot} slices={slices} dashboardPalette />}
            </DashboardLazyCard>
            {key === 'profits' && finance.excluded > 0 && <p className="dashboard-note">{t('تُستبعد الحجوزات التي لم تُسجّل تكلفتها من حساب الربح.', 'Reservations with missing costs are excluded from profit.')}</p>}
        </section>;
    }

    return <div className="owner-dashboard" aria-busy={loading || undefined}>
        <label className="dashboard-mobile-scope">
            <span>{t('الصيدلية النشطة', 'Active pharmacy')}</span>
            <select className="overview-period" value={activePharmacy} onChange={event => onPharmacyChange(event.target.value)}>
                <option value="">{t('كل صيدلياتي', 'All my pharmacies')}</option>
                {pharmacies.map(site => <option key={site.id} value={site.id}>{site.name[language] || site.name}</option>)}
            </select>
        </label>
        <header className="overview-header">
            <div className="overview-title-group"><h2 title={t('لوحة المعلومات', 'Dashboard')}>{t('لوحة المعلومات', 'Dashboard')}</h2>
                <div className="overview-scope"><p>{region ? translate(regions[region]) : (activePharmacy ? availableSites[0]?.name[language] : t('كل صيدلياتي', 'All my pharmacies'))}</p>
                    {region && <button type="button" onClick={() => setRegion('')}>{t('عرض الكل', 'Show all')}</button>}</div>
            </div>
            <div className="overview-actions">
                {from && <small dir="ltr">{periodLabel}</small>}{periodControl}
                <div className="overview-edit-actions">
                    <button type="button" className="today-outline" aria-pressed={editing} onClick={() => setEditing(!editing)}><DashboardIcon name="edit" />{editing ? t('تم', 'Done') : t('تعديل البطاقات', 'Edit cards')}</button>
                    {editing && <button type="button" className="today-outline" onClick={() => picker.current.showModal()}><DashboardIcon name="add" />{t('إظهار بطاقة', 'Show card')}</button>}
                </div>
                <div className="overview-header-controls">
                    <button type="button" className="today-outline today-theme" aria-pressed={theme === 'dark'} aria-label={t('الوضع الداكن', 'Dark mode')} onClick={onTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
                    <button type="button" className="today-outline" lang={t('en', 'ar')} onClick={onLanguage}>{t('English', 'العربية')}</button>
                </div>
            </div>
        </header>
        {error && <p className="dashboard-notice"><Toast error>{t('تعذّر تحميل بيانات لوحة المعلومات.', 'The dashboard data could not be loaded.')}</Toast>
            <button className="today-outline" type="button" onClick={sitesError ? onRetrySites : () => retry(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></p>}
        {!loading && !error && live && !availableSites.length && <p className="dashboard-notice">{t('لا توجد صيدليات متاحة للعرض.', 'There are no pharmacies to display.')}
            <button className="today-outline" type="button" onClick={onOpenPharmacies}>{t('فتح صيدلياتي', 'Open My pharmacies')}</button></p>}
        {editing && <div className="overview-arrange-tools" role="group" aria-label={t('ترتيب البطاقات', 'Arrange cards')}>
            <button type="button" className="today-outline" onClick={board.auto}>{t('ترتيب تلقائي', 'Auto arrange')}</button>
            <button type="button" className="today-outline" disabled={!board.canUndo} onClick={board.undo}>{t('تراجع', 'Undo')}</button>
            <button type="button" className="today-outline" disabled={!board.canRedo} onClick={board.redo}>{t('إعادة', 'Redo')}</button>
            <button type="button" className="today-outline" onClick={board.reset}>{t('الترتيب الافتراضي', 'Reset layout')}</button>
        </div>}
        <dialog className="overview-card-picker" ref={picker} aria-labelledby={pickerTitle} onClick={event => { if (event.target === picker.current) picker.current.close(); }}>
            <div className="overview-panel-head"><h3 id={pickerTitle}>{t('البطاقات المخفية', 'Hidden cards')}</h3><button type="button" className="today-outline" onClick={() => picker.current.close()}>{t('إغلاق', 'Close')}</button></div>
            <div data-card-picker-list>{layout.hidden.length ? layout.hidden.map(key => <button type="button" key={key} onClick={() => {
                board.commit({ ...layout, hidden: layout.hidden.filter(item => item !== key) });
                picker.current.close();
            }}>{translate(cards[key])}<DashboardIcon name="add" /></button>) : <p className="overview-empty">{t('جميع البطاقات ظاهرة.', 'All cards are visible.')}</p>}</div>
        </dialog>
        {board.insights.length > 0 && <div className="dashboard-insights">
            {board.insights.map(key => <div key={key}>{cardContent(key)}</div>)}
        </div>}
        <div className="overview-board" ref={board.board} data-editing={editing || undefined} style={{ '--board-height': board.measured.width ? board.height + 'px' : '360px' }}>
            {board.measured.width > 0 && layout.order.filter(key => board.packed[key]).map(key => {
                const item = board.drag?.key === key ? board.drag : board.packed[key];
                const moving = board.drag?.key === key;
                return <div className="overview-card-shell" key={key} data-card-shell={key}
                    data-dragging={moving && item.side === 'drag' || undefined} data-resizing={moving && item.side !== 'drag' || undefined}
                    data-custom-height={!metricKeys.includes(key) || undefined}
                    style={{ '--slot-left': item.x + 'px', '--slot-top': item.y + 'px', '--slot-width': item.w + 'px', '--slot-height': item.h + 'px' }}>
                    {cardContent(key)}
                    {editing && <DashboardCardEditor board={board} cardKey={key} label={translate(cards[key])} item={item} rtl={rtl} t={t} />}
                </div>;
            })}
            {board.drag?.inline?.line != null && <span className="overview-snap-guide" data-guide="inline" style={{ insetInlineStart: board.drag.inline.line, height: board.height }} />}
            {board.drag?.block?.line != null && <span className="overview-snap-guide" data-guide="block" style={{ top: board.drag.block.line }} />}
            {!board.measured.width && <Skeleton variant="chart" label={loadingLabel} />}
        </div>
        {layout.hidden.length === layout.order.length && <p className="overview-empty">{t('يمكنك إظهار البطاقات من وضع التعديل.', 'Choose Edit cards, then Show card.')}</p>}
    </div>;
}
