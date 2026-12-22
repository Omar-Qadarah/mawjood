import Skeleton from '../../components/Skeleton.jsx';
import { lazy } from 'react';
import DashboardIcon from './DashboardIcon.jsx';
import DashboardLazyCard from './DashboardLazyCard.jsx';
import { kinds } from './dashboardData.js';

const Chart = lazy(() => import('./DashboardChart.jsx'));

export function MoneyCard({ name, title, value, language, caption, partial, loading }) {
    const rtl = language === 'ar';
    const amount = value == null ? '—' : new Intl.NumberFormat(rtl ? 'ar-JO' : 'en-JO', {
        minimumFractionDigits: 2, maximumFractionDigits: 3,
    }).format(value);
    return <div className="overview-metric dashboard-money" data-card={name}>
        <DashboardIcon name={name} /><span>{title}</span>
        <strong data-long={amount.length > 9 || undefined}>{loading ? <Skeleton variant="compact" /> : <bdi key={amount} className="dashboard-amount">{amount}</bdi>}<em>{rtl ? 'د.أ' : 'JOD'}</em></strong>
        <small>{partial ? (rtl ? 'بيانات التكلفة غير مكتملة' : 'Incomplete cost data') : caption}</small>
    </div>;
}

export function FinanceChart({ title, language, summary, board, periodControl, monthly, loading, error }) {
    const rtl = language === 'ar';
    const t = (ar, en) => rtl ? ar : en;
    const { layout, editing } = board;
    const type = layout.type.financial;
    const series = [
        { key: 'sales', label: t('المبيعات', 'Sales') },
        { key: 'profits', label: t('الربح الإجمالي', 'Gross profit') },
    ];
    const pending = t('جارٍ التحميل', 'Loading');
    return <section className="overview-panel overview-trend dashboard-finance" data-card="financial" aria-label={title}>
        <div className="overview-panel-head">
            <h3>{title} <small>{t('د.أ', 'JOD')}</small></h3>
            <div className="overview-options">
                {periodControl}
                {editing && <select className="overview-period" value={type} aria-label={t('نوع الرسم', 'Chart type') + ' · ' + title}
                    onChange={event => board.commit({ ...layout, type: { ...layout.type, financial: event.target.value } })}>
                    {['line', 'bar', 'area'].map(key => <option key={key} value={key}>{kinds[key][rtl ? 0 : 1]}</option>)}
                </select>}
            </div>
        </div>
        <DashboardLazyCard label={pending}>
            {error ? <p className="overview-empty">{t('بيانات الرسم غير متاحة حاليًا.', 'Chart data is currently unavailable.')}</p>
                : loading ? <Skeleton variant="chart" label={pending} />
                : <Chart key={type + ':' + summary.points.length} type={type} language={language} rows={summary.points} series={series} monetary monthly={monthly} dashboardPalette />}
        </DashboardLazyCard>
        {summary.excluded > 0 && <p className="dashboard-note">
            {t('استُبعد من الربح كل حجز بتكلفة ناقصة أو بعملة أخرى.', 'Profit excludes pickups with missing costs or a different currency.')}
            {' ('}{new Intl.NumberFormat(rtl ? 'ar-JO' : 'en').format(summary.excluded)}{')'}
        </p>}
    </section>;
}
