import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail } from '../../displayEmail.js';
import { useEffect, useState } from 'react';
import AdminPharmacyReviewSummary from './AdminPharmacyReviewSummary.jsx';
import AdminReviewDecision from '../admin-review/AdminReviewDecision.jsx';
import { decideReview } from '../admin-review/reviewApi.js';
import { reviewCopy } from '../admin-review/reviewCopy.js';
import { approveLegacyPharmacy, pharmacyDisplayStatus } from './adminPharmaciesApi.js';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { cityLabel, days, nameFor, regionLabel, weeklySlots } from '../pharmacies/pharmacyData.js';

export default function AdminPharmacyDetails({ id, row, result, language, expanded, onClose, onExpand, onRetry, headingRef, onEdit, onDecisionChanged }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const [failed, setFailed] = useState({});
    const [deciding, setDeciding] = useState(false);
    const [actionError, setActionError] = useState('');
    const [approved, setApproved] = useState(false);
    const pharmacy = result.data?.data;
    const review = pharmacy?.registration_review;
    const labels = { ...reviewCopy[language], approve: t('قبول الصيدلية', 'Approve pharmacy'), reject: t('رفض الصيدلية', 'Reject pharmacy') };
    const identity = pharmacy ?? row;
    const confirmation = {
        subject: nameFor(identity, language),
        approveTitle: t('تأكيد قبول الصيدلية', 'Confirm pharmacy approval'),
        approveDescription: t('سيتم اعتماد الصيدلية وتفعيلها بعد التأكيد.', 'Confirming will approve and activate the pharmacy.'),
        rejectTitle: t('تأكيد رفض الصيدلية', 'Confirm pharmacy rejection'),
    };
    const number = new Intl.NumberFormat(t('ar-JO', 'en'), { useGrouping: false });
    const date = value => value ? new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'Asia/Amman' }).format(new Date(value)) : '—';
    const status = { active: t('نشطة', 'Active'), pending: t('بانتظار الموافقة', 'Awaiting approval'), suspended: t('موقوفة', 'Suspended'), rejected: t('مرفوضة', 'Rejected') };
    const hours = weeklySlots(pharmacy?.opening_hours);
    const dayLabel = entry => entry.day ? days[entry.day]?.[language === 'ar' ? 0 : 1] : date(entry.date + 'T12:00:00Z');

    useEffect(() => { headingRef.current?.focus({ preventScroll: true }); }, [id, headingRef]);

    const fields = pharmacy ? [
        [t('الاسم بالعربية', 'Arabic name'), pharmacy.name_ar, 'ar'],
        [t('الاسم بالإنجليزية', 'English name'), pharmacy.name_en, 'en'],
        [t('رقم الترخيص', 'Licence number'), pharmacy.license_no],
        [t('الحالة', 'Status'), status[pharmacyDisplayStatus(pharmacy)]],
        [t('المحافظة', 'Governorate'), regionLabel(pharmacy.governorate, language)],
        [t('المدينة', 'City'), cityLabel(pharmacy.city, language)],
        [t('العنوان', 'Address'), pharmacy.address],
        [t('الهاتف', 'Phone'), pharmacy.phone],
        [t('البريد الإلكتروني', 'Email'), displayEmail(pharmacy.email)],
        [t('الإحداثيات', 'Coordinates'), [pharmacy.latitude, pharmacy.longitude].every(Number.isFinite)
            ? [pharmacy.latitude, pharmacy.longitude].join(', ') : null],
        [t('تاريخ الإضافة', 'Date added'), date(pharmacy.created_at)],
    ] : [];
    const images = [['profile', t('صورة الصيدلية', 'Pharmacy photo')], ['cover', t('صورة الغلاف', 'Cover photo')]]
        .filter(([kind]) => pharmacy?.[kind + '_photo_url'] && !failed[kind]);

    async function saveDecision(action, reason) {
        if (deciding) return;
        setDeciding(true);
        setActionError('');
        try {
            if (review) await decideReview(review.id, action, reason);
            else if (action === 'approve') await approveLegacyPharmacy(id);
            setApproved(action === 'approve');
            onDecisionChanged();
        } catch (error) {
            if (error.status === 409) onDecisionChanged();
            setActionError(error.status === 409 ? 'conflict' : [401, 403, 419].includes(error.status) ? 'accessError' : 'saveError');
        } finally {
            setDeciding(false);
        }
    }

    return <aside className="admin-panel admin-review-details admin-pharmacy-details" aria-labelledby="admin-pharmacy-detail-heading">
        <header className="admin-review-detail-heading">
            <div>
                <h2 id="admin-pharmacy-detail-heading" ref={headingRef} tabIndex={-1}><bdi>{nameFor(identity, language) || '#' + number.format(id)}</bdi></h2>
                {identity?.status && <span className="admin-review-badge" data-status={pharmacyDisplayStatus(identity)}>{status[pharmacyDisplayStatus(identity)]}</span>}
                {identity?.city && <span>{cityLabel(identity.city, language)}</span>}
            </div>
            <div className="admin-review-detail-controls">
                <button type="button" className="admin-outline admin-icon-button admin-pharmacy-expand" disabled={deciding} onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button type="button" className="admin-outline admin-icon-button" disabled={deciding} onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}><AdminIcon name="close" /></button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل الصيدلية…', 'Loading pharmacy details…')} />}
            {result.error && <div>
                {result.error.status === 404 ? <p role="alert">{t('هذه الصيدلية غير متاحة.', 'This pharmacy is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل التفاصيل.', 'Could not load pharmacy details.')}</Toast>}
                {result.error.status !== 404 && <button type="button" className="admin-outline" onClick={onRetry}>{t('إعادة المحاولة', 'Try again')}</button>}
            </div>}
            {pharmacy && <>
                <section><div className="admin-pharmacy-detail-actions"><h3>{t('بيانات الصيدلية', 'Pharmacy information')}</h3>
                    <button type="button" className="admin-outline" disabled={deciding} onClick={event => onEdit(event, pharmacy)}>
                        <AdminIcon name="pencil" />{t('تعديل بيانات الصيدلية', 'Edit pharmacy details')}
                    </button>
                </div>
                    <dl className="admin-review-context">{fields.map(([label, value, lang]) => <div key={label}>
                        <dt>{label}</dt><dd><bdi lang={lang}>{value || '—'}</bdi></dd>
                    </div>)}</dl>
                </section>
                {pharmacyDisplayStatus(pharmacy) === 'pending' && <AdminPharmacyReviewSummary key={language} pharmacy={pharmacy} language={language} />}
                {images.length > 0 && <div className="admin-pharmacy-images">
                    {images.map(([kind, label]) => <a key={kind} href={pharmacy[kind + '_photo_url']} target="_blank" rel="noopener" referrerPolicy="same-origin">
                        <img src={pharmacy[kind + '_photo_url']} alt={label} width={kind === 'cover' ? 320 : 160} height={120} loading="lazy" onError={() => setFailed(previous => ({ ...previous, [kind]: true }))} />
                    </a>)}
                </div>}
                <section><h3>{t('أوقات الدوام', 'Opening hours')}</h3>
                    {hours.length ? <dl className="admin-review-context">{Object.keys(days).map(key => {
                        const slots = hours.filter(entry => entry.day === key);
                        return <div key={key}><dt>{dayLabel({ day: key })}</dt><dd>{slots.length ? slots.map(slot =>
                            <div key={slot.opens_at}><bdi>{slot.opens_at}–{slot.closes_at}</bdi></div>) : t('مغلق', 'Closed')}</dd></div>;
                    })}{hours.filter(entry => entry.date).map(entry => <div key={entry.date + entry.opens_at}><dt>{dayLabel(entry)}</dt>
                        <dd><bdi>{entry.opens_at}–{entry.closes_at}</bdi></dd></div>)}</dl>
                    : <p className="admin-pharmacy-empty-note">{t('لم تُسجَّل أوقات الدوام.', 'Opening hours have not been provided.')}</p>}
                </section>
                <section><h3>{t('شركات التأمين', 'Insurance companies')}</h3>
                    {pharmacy.insurance_companies?.length ? <ul className="admin-pharmacy-insurers">{pharmacy.insurance_companies.map(company =>
                        <li key={company.id}><bdi>{company.name}</bdi></li>)}</ul> : <p className="admin-pharmacy-empty-note">{t('لا توجد شركات تأمين مسجّلة.', 'No insurance companies are listed.')}</p>}
                </section>
            </>}
        </div>
        {pharmacy?.status === 'pending' && <AdminReviewDecision key={review?.id || 'legacy'}
            review={review ?? { status: 'pending' }} labels={labels} date={date} busy={deciding}
            error={labels[actionError]} canReject={Boolean(review)} onDecide={saveDecision} confirmation={confirmation} />}
        {pharmacy?.status === 'active' && (approved || actionError) && <div className="admin-review-actions">
            {approved && <Toast>{t('تم قبول الصيدلية.', 'Pharmacy approved.')}</Toast>}
            {actionError && <Toast error>{labels[actionError]}</Toast>}
        </div>}
    </aside>;
}
