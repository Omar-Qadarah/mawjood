import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useRef } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { days, regionLabel } from '../pharmacies/pharmacyData.js';
import { dateText } from './activityDates.js';
import { auditAction, auditActor, auditField, auditSection, auditSubject, auditValue } from './activityDisplay.js';

export default function AdminActivityDetails({ id, row, result, language, expanded, onExpand, onClose, onRetry, navigate }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const heading = useRef(null);
    const event = result.data?.data;
    const identity = event ?? row;
    const section = event && auditSection(event);

    useEffect(() => heading.current?.focus({ preventScroll: true }), []);

    function value(raw, key) {
        if (key === 'governorate' && raw) return regionLabel(raw, language);
        const formatted = auditValue(raw, key, event, language, days);
        return Array.isArray(formatted) ? <ul>{formatted.map((part, index) => <li key={index}><bdi>{part}</bdi></li>)}</ul> : <bdi>{formatted}</bdi>;
    }

    return <aside className="admin-panel admin-review-details admin-activity-details" aria-labelledby="admin-activity-title">
        <header className="admin-review-detail-heading">
            <div><h2 id="admin-activity-title" ref={heading} tabIndex={-1}>{identity ? auditAction(identity, language) : <bdi>#{id}</bdi>}</h2>
                {identity && <bdi>{auditSubject(identity, language)}</bdi>}
            </div>
            <div className="admin-review-detail-controls">
                <button className="admin-outline admin-icon-button admin-activity-expand" type="button" onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button className="admin-outline admin-icon-button" type="button" onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}>
                    <AdminIcon name="close" />
                </button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل الإجراء…', 'Loading activity details…')} />}
            {result.error && <div className="admin-activity-error">
                {result.error.status === 404 ? <p role="alert">{t('هذا الحدث غير متاح.', 'This event is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل تفاصيل الإجراء.', 'Could not load activity details.')}</Toast>}
                {result.error.status !== 404 && <button className="admin-outline" type="button" onClick={onRetry}>{t('إعادة المحاولة', 'Try again')}</button>}
            </div>}
            {event && <>
                <dl className="admin-review-context">
                    <div><dt>{t('المنفّذ', 'Actor')}</dt><dd><bdi>{auditActor(event, language)}</bdi></dd></div>
                    <div><dt>{t('التاريخ والوقت', 'Date and time')}</dt><dd><bdi>{dateText(event.created_at, language, true)}</bdi></dd></div>
                    <div><dt>{t('السجل المرتبط', 'Related record')}</dt><dd>
                        {event.subject_available && section ? <button type="button" className="admin-review-link" onClick={() => navigate(section, { id: event.subject_id })}>
                            <bdi>{auditSubject(event, language)}</bdi></button> : <bdi>{auditSubject(event, language)}</bdi>}
                    </dd></div>
                    <div><dt>{t('رقم الحدث', 'Event ID')}</dt><dd><bdi>#{event.id}</bdi></dd></div>
                </dl>
                <section>
                    <h3>{t('التغييرات', 'Changes')}</h3>
                    {event.changes?.length ? <table className="admin-review-compare admin-activity-compare">
                        <thead><tr><th scope="col">{t('الحقل', 'Field')}</th><th scope="col">{t('قبل', 'Before')}</th><th scope="col">{t('بعد', 'After')}</th></tr></thead>
                        <tbody>{event.changes.map(change => <tr key={change.field}>
                            <th scope="row">{auditField(change.field, language)}</th>
                            <td>{value(change.before, change.field)}</td>
                            <td>{value(change.after, change.field)}</td>
                        </tr>)}</tbody>
                    </table> : <p className="admin-activity-note">{t('لا توجد قيم مقارنة مسجّلة لهذا الحدث.', 'No comparison values were recorded for this event.')}</p>}
                </section>
            </>}
        </div>
    </aside>;
}

