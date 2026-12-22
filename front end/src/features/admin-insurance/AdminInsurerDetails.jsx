import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useRef } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { insurerDisplayName, insurerNames } from './insurerNames.js';

export default function AdminInsurerDetails({ id, row, result, language, expanded, onClose, onExpand, onRetry, statusLabel, onEdit }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const heading = useRef(null);
    const insurer = result.data?.data;
    const identity = insurer ?? row;
    const { name_ar, name_en } = insurerNames(insurer);

    useEffect(() => heading.current?.focus({ preventScroll: true }), []);

    return <aside className="admin-panel admin-review-details admin-insurance-details" aria-labelledby="admin-insurer-title">
        <header className="admin-review-detail-heading">
            <div>
                <h2 id="admin-insurer-title" ref={heading} tabIndex={-1}><bdi>{identity ? insurerDisplayName(identity, language) : '#' + id}</bdi></h2>
                {identity && <span className="admin-review-badge" data-status={identity.is_active ? 'active' : 'inactive'}>{statusLabel(identity)}</span>}
            </div>
            <div className="admin-review-detail-controls">
                <button type="button" className="admin-outline admin-icon-button admin-insurance-expand" onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button type="button" className="admin-outline admin-icon-button" onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}>
                    <AdminIcon name="close" />
                </button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل الشركة…', 'Loading company details…')} />}
            {result.error && <div className="admin-insurance-error">
                {result.error.status === 404 ? <p role="alert">{t('شركة التأمين غير متاحة.', 'This insurance company is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل تفاصيل الشركة.', 'Could not load company details.')}</Toast>}
                {result.error.status !== 404 && <button type="button" className="admin-outline" onClick={onRetry}>
                    {t('إعادة المحاولة', 'Try again')}
                </button>}
            </div>}
            {insurer && <>
                <section>
                    <div className="admin-insurance-details-actions">
                        <h3>{t('بيانات شركة التأمين', 'Company details')}</h3>
                        <button type="button" className="admin-outline" aria-haspopup="dialog" onClick={event => onEdit(event, insurer)}>
                            <AdminIcon name="pencil" />{t('تعديل شركة التأمين', 'Edit insurance company')}
                        </button>
                    </div>
                    <dl className="admin-review-context">
                        <div><dt>{t('الاسم بالعربية', 'Arabic name')}</dt><dd>{name_ar ? <bdi lang="ar">{name_ar}</bdi> : '—'}</dd></div>
                        <div><dt>{t('الاسم بالإنجليزية', 'English name')}</dt><dd>{name_en ? <bdi lang="en">{name_en}</bdi> : '—'}</dd></div>
                        {!name_ar && !name_en && <div><dt>{t('الاسم المسجّل', 'Registered name')}</dt><dd><bdi>{insurer.name}</bdi></dd></div>}
                    </dl>
                </section>
                <section>
                    <h3>{t('الصيدليات المرتبطة', 'Associated pharmacies')}</h3>
                    {insurer.pharmacies.length ? <ul className="admin-insurance-pharmacies">
                        {insurer.pharmacies.map(pharmacy => <li key={pharmacy.id}>
                            <bdi>{pharmacy['name_' + language] || pharmacy.name_ar || pharmacy.name_en}</bdi>
                        </li>)}
                    </ul> : <p className="admin-insurance-note">{t('لا توجد صيدليات مرتبطة بهذه الشركة.', 'No pharmacies are associated with this company.')}</p>}
                </section>
            </>}
        </div>
    </aside>;
}

