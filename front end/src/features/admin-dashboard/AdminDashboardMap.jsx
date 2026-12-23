import DashboardMap from '../dashboard/DashboardMap.jsx';
import { governorates, regionIds } from './dashboardConfig.js';

export default function AdminDashboardMap({ language, region, onSelect, data, formatMoney, formatNumber, profit, onModeChange }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const mode = <select className="overview-period admin-map-mode" aria-label={t('وضع الخريطة', 'Map mode')}
        value={profit ? 'revenue' : 'overview'} onChange={event => onModeChange(event.target.value === 'revenue')}>
        <option value="overview">{t('الحجوزات', 'Reservations')}</option>
        <option value="revenue">{t('الإيرادات', 'Revenue')}</option>
    </select>;
    const names = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => [id, name]));
    const selection = { language, selected: regionIds[region] || '', onSelect: id => onSelect(names[id] || '') };
    if (!profit) {
        const counts = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => {
            const row = data.regions[name];
            return [id, { bookings: row.created_reservations, pickedUp: row.completed_reservations }];
        }));
        return <>
            <div className="overview-panel-head"><div>
                <h3>{t('الحجوزات حسب المحافظة', 'Reservations by governorate')}</h3>
                <p>{t('الصيدليات حسب المحافظة', 'Pharmacies by governorate')}</p>
            </div>{mode}</div>
            <DashboardMap {...selection} counts={counts} />
        </>;
    }
    const peak = Math.max(0, ...Object.values(data.regions).map(row => Number(row.service_fee_revenue)));
    const atlas = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => {
        const row = data.regions[name];
        return [id, { filled: row.has_pharmacies, intensity: peak ? Number(row.service_fee_revenue) / peak * 100 : undefined }];
    }));
    return <>
        <header className="overview-panel-head"><h3>{t('الإيرادات حسب المحافظة', 'Revenue by governorate')}</h3>{mode}</header>
        <DashboardMap {...selection} counts={{}} atlas={atlas} revenueMode renderStats={current => {
                const name = names[current];
                const metric = name ? data.regions[name] : data.metrics;
                return <>
                    <strong>{name ? governorates[name][language === 'ar' ? 0 : 1] : t('جميع المحافظات', 'All governorates')}</strong>
                    <span>{t('الصيدليات النشطة', 'Active pharmacies')}<b>{formatNumber(metric.active_pharmacies)}</b></span>
                    <span>{t('الحجوزات المستلمة', 'Picked-up reservations')}<b>{formatNumber(metric.completed_reservations)}</b></span>
                    <span>{t('إيرادات رسوم الخدمة', 'Service fee revenue')}<b><bdi>{formatMoney(metric.service_fee_revenue)}</bdi></b></span>
                </>;
            }}
            legend={<div className="admin-map-scale">{peak > 0 ? <><span>{formatMoney(0)}</span><i aria-hidden="true" /><span>{formatMoney(peak)}</span></> : t('لم تُسجّل إيرادات خلال هذه الفترة', 'No revenue in this period')}</div>} />
    </>;
}
