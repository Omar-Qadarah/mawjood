import DashboardMap from '../dashboard/DashboardMap.jsx';
import { governorates, regionIds } from './dashboardConfig.js';

export default function AdminDashboardMap({ language, region, onSelect, data, formatMoney, formatNumber, profit, setProfit }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const peak = Math.max(0, ...Object.values(data.regions).map(row => Number(row.service_fee_revenue)));
    const names = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => [id, name]));
    const atlas = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => {
        const row = data.regions[name];
        return [id, { filled: row.has_pharmacies, intensity: profit && peak ? Number(row.service_fee_revenue) / peak * 100 : undefined }];
    }));
    return <>
        <header className="overview-panel-head"><h3>{t('التوزيع حسب المحافظة', 'Distribution by governorate')}</h3>
            <select className="overview-period" aria-label={t('وضع الخريطة', 'Map mode')}
                value={profit ? 'revenue' : 'overview'} onChange={event => setProfit(event.target.value === 'revenue')}>
                <option value="overview">{t('نظرة عامة', 'Overview')}</option>
                <option value="revenue">{t('الإيرادات', 'Revenue')}</option>
            </select>
        </header>
        <DashboardMap language={language} selected={regionIds[region] || ''} onSelect={id => onSelect(names[id] || '')}
            counts={{}} atlas={atlas} revenueMode={profit} renderStats={current => {
                const name = names[current];
                const metric = name ? data.regions[name] : data.metrics;
                return <>
                    <strong>{name ? governorates[name][language === 'ar' ? 0 : 1] : t('جميع المحافظات', 'All governorates')}</strong>
                    <span>{t('الصيدليات النشطة', 'Active pharmacies')}<b>{formatNumber(metric.active_pharmacies)}</b></span>
                    <span>{t('الحجوزات المستلمة', 'Picked-up reservations')}<b>{formatNumber(metric.completed_reservations)}</b></span>
                    {profit && <span>{t('إيرادات رسوم الخدمة', 'Service fee revenue')}<b><bdi>{formatMoney(metric.service_fee_revenue)}</bdi></b></span>}
                </>;
            }}
            legend={profit
                ? <div className="admin-map-scale">{peak > 0 ? <><span>{formatMoney(0)}</span><i aria-hidden="true" /><span>{formatMoney(peak)}</span></> : t('لم تُسجّل إيرادات خلال هذه الفترة', 'No revenue in this period')}</div>
                : <div className="admin-map-key"><span>{t('توجد صيدليات', 'With pharmacies')}</span><span>{t('لا توجد صيدليات', 'Without pharmacies')}</span></div>} />
    </>;
}
