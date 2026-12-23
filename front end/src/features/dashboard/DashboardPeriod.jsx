import { useState } from 'react';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';

const amman = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman', dateStyle: 'short' });

export default function DashboardPeriod({ language, value, onChange, preset }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const today = amman.format(new Date());
    const [draft, setDraft] = useState(null);
    const dates = draft ?? { from: value.from || '', to: value.to || '' };
    const all = value.period === 'all';
    function change(next) {
        setDraft(next);
        if (!next.from && !next.to) onChange({ period: 'all' });
        if (next.from && next.to && Date.parse(next.to) - Date.parse(next.from) <= 365 * 86400000) {
            onChange({ ...next, group: value.group });
        }
    }
    return <div className="dashboard-period">
        <ReservationDateFilter language={language} {...dates} anchorDate={today} maxDays={366} onChange={change}
            onDismiss={() => setDraft(null)} />
        <select className="overview-period" aria-label={t('الفترة الزمنية', 'Date range')} value={value.period ?? 'custom'}
            onChange={event => onChange({ period: event.target.value, group: event.target.value === 'all' ? undefined : value.group })}>
            <option value="7">{t('آخر ٧ أيام', 'Last 7 days')}</option>
            <option value={preset}>{preset === '14' ? t('آخر ١٤ يومًا', 'Last 14 days') : t('آخر ٣٠ يومًا', 'Last 30 days')}</option>
            <option value="all">{t('جميع الأوقات', 'All time')}</option>
            {!value.period && <option value="custom">{t('فترة مخصصة', 'Custom range')}</option>}
        </select>
        <select className="overview-period" aria-label={t('تجميع النتائج', 'Group by')} value={all ? 'month' : value.group ?? 'day'}
            disabled={all} onChange={event => onChange({ ...value, group: event.target.value })}>
            <option value="day">{t('يومي', 'Daily')}</option>
            <option value="week">{t('أسبوعي', 'Weekly')}</option>
            <option value="month">{t('شهري', 'Monthly')}</option>
        </select>
    </div>;
}
