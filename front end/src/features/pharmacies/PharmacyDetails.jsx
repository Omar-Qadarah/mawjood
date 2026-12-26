import Toast from '../../components/Toast.jsx';
import { useState } from 'react';
import { cityLabel, days, nameFor, pharmacyStatus, regionLabel, weeklySlots } from './pharmacyData.js';
import PharmacyIcon from './PharmacyIcon.jsx';

import { insurerDisplayName } from '../admin-insurance/insurerNames';

export default function PharmacyDetails({ language, details, companies, onEdit, onSuggest, onRefresh }) {
    const i = language === 'ar' ? 0 : 1;
    const t = (ar,en) => i ? en : ar;
    const { site, review, suggestions } = details;
    const [suggestion, setSuggestion] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const pending = review?.status === 'pending' || site.status === 'pending' && !review;
    const rejected = review?.status === 'rejected';
    const approved = review?.status === 'approved';
    const proposed = review?.proposed_data;
    const registration = review?.type === 'pharmacy_registration' && site.status === 'pending';
    const status = pending ? 'pending' : rejected ? 'rejected' : site.status;
    const time = new Intl.DateTimeFormat(i ? 'en' : 'ar-JO', { hour:'numeric', minute:'numeric', timeZone:'UTC' });
    const formatTime = value => value === '24:00' ? t('منتصف الليل','Midnight') : time.format(new Date('2000-01-01T' + value + ':00Z'));
    const companyById = new Map(companies.map(item => [item.id, insurerDisplayName(item, language)]));

    function summary(info) {
        const values = [
            [t('الاسم بالعربي','Arabic name'), info.name_ar],[t('الاسم بالإنجليزي','English name'), info.name_en],
            [t('المدينة','City'),cityLabel(info.city,language)],[t('العنوان','Address'),info.address],[t('رقم الهاتف','Phone number'),info.phone],
            [t('الإحداثيات','Coordinates'),info.latitude && info.longitude ? `${info.latitude}, ${info.longitude}` : null],
        ];
        const photos = ['cover','profile'].map(kind => info[kind + '_photo_url']);
        return <>
            {photos[0] && <img className="managed-photo-cover" src={photos[0]} alt={t('صورة خلفية الصيدلية','Pharmacy cover')} />}
            <div className="managed-pharmacy-intro">
                {photos[1] ? <img className="managed-photo-profile" src={photos[1]} alt="" /> : <span className="managed-photo-profile"><PharmacyIcon name="store" /></span>}
                <div><strong>{nameFor(info, language)}</strong><small>{regionLabel(info.governorate,language)}</small></div>
            </div>
            <div className="managed-summary-grid">
                <section><h3>{t('اسم الصيدلية والموقع','Pharmacy name and location')}</h3>
                    <dl>{values.map(([label,value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value || '—'}</bdi></dd></div>)}</dl></section>
                <section><h3>{t('أوقات الدوام','Opening hours')}</h3>
                    <dl>{Object.entries(days).map(([key,label]) => {
                        const slots = weeklySlots(info.opening_hours).filter(slot => slot.day === key);
                        return <div key={key}><dt>{label[i]}</dt><dd>{slots.length ? slots.map(slot =>
                            <bdi key={slot.opens_at}>{formatTime(slot.opens_at)} – {formatTime(slot.closes_at)}</bdi>)
                            : t('مغلق','Closed')}</dd></div>;
                    })}</dl></section>
                <section><h3>{t('شركات التأمين','Insurance companies')}</h3><p>{(info.insurer_ids || []).map(id => companyById.get(id)).filter(Boolean).join(t('، ', ', ')) || '—'}</p></section>
            </div>
        </>;
    }

    async function submitSuggestion(event) {
        event.preventDefault();
        if (busy) return;
        if (!suggestion?.name.trim()) {
            setError(t('أدخل اسم شركة التأمين.', 'Enter the insurance company name.'));
            return;
        }
        setBusy(true);
        setError('');
        try {
            await onSuggest(suggestion.name.trim(), suggestion.reviewId);
            setSuggestion(null);
        } catch (exception) {
            if (exception.status !== 409 && exception.status !== 422) {
                setError(t('تعذّر التأكد من إرسال الاقتراح. حدّث الطلبات قبل المحاولة مجددًا.', 'Could not confirm submission. Refresh requests before trying again.'));
                return;
            }
            setError(t('تعذّر إرسال الاقتراح. تحقّق مما إذا كانت الشركة مدرجة بالفعل أو قيد المراجعة.', 'Could not send the suggestion. Check whether the company already exists or is under review.'));
        } finally { setBusy(false); }
    }

    return <>
        <div className="managed-pharmacy-intro managed-status-bar">
            <span className="managed-status owner-portal-badge" data-status={status}>{(pharmacyStatus[status] || pharmacyStatus.active)[i]}</span>
            {pending ? <button type="button" className="today-outline" onClick={onRefresh}>{t('تحديث الحالة','Refresh status')}</button>
                : <button type="button" className="today-primary" onClick={onEdit}>{rejected && review.can_resubmit ? t('تعديل وإعادة الإرسال','Edit and resubmit') : t('تعديل البيانات','Edit details')}</button>}
        </div>
        {review && <div className="managed-request" role="status" data-rejected={rejected || undefined} data-approved={approved || undefined} data-feedback={rejected ? 'danger' : undefined}>
            {approved && <strong className="managed-status" data-review="approved">{t('مقبول', 'Approved')}</strong>}
            <p>{pending ? t('الطلب في انتظار موافقة مسؤول النظام.', 'The request is awaiting admin approval.')
                : rejected ? t('الطلب مرفوض.', 'The request was rejected.')
                    : t('وافق مسؤول النظام على الطلب. البيانات المعتمدة سارية.', 'The admin approved the request. The approved details are active.')}</p>
            {rejected && review.rejection_reason && <div className="managed-rejection-reason">
                <strong>{t('سبب الرفض', 'Reason for rejection')}</strong>
                <p dir="auto">{review.rejection_reason}</p>
            </div>}
            {!registration && proposed && (pending || rejected) && <details><summary>{t('عرض البيانات المرسلة','View submitted details')}</summary>{summary({ ...site, ...proposed })}</details>}
        </div>}
        {(pending || rejected) && <h3>{registration ? t('البيانات المرسلة','Submitted details') : t('البيانات المعتمدة','Approved details')}</h3>}
        {summary(registration && proposed ? { ...site, ...proposed } : site)}
        <div className="managed-request">
            <div className="managed-pharmacy-intro managed-insurance-heading"><h3>{t('طلبات إضافة شركات تأمين','Insurance company requests')}</h3>
                <button type="button" className="today-outline" disabled={busy} aria-expanded={suggestion !== null} onClick={() => { setError(''); setSuggestion(suggestion ? null : { name:'' }); }}>
                    {t('طلب إضافة شركة تأمين','Suggest an insurer')}</button></div>
            {suggestions.length ? <ul className="managed-insurer-list">{suggestions.map(item => <li key={item.id}>
                <div className="managed-insurer-request-heading">
                    <strong>{item.proposed_data.name}</strong>
                    <span className="managed-status owner-portal-badge" data-status={item.status}>{(pharmacyStatus[item.status] || pharmacyStatus.pending)[i]}</span>
                    {item.can_resubmit && <button type="button" className="today-outline" disabled={busy} onClick={() => { setError(''); setSuggestion({ name:item.proposed_data.name, reviewId:item.id }); }}>
                        {t('تعديل وإعادة الإرسال','Edit and resubmit')}</button>}
                </div>
                {item.rejection_reason && <div className="managed-rejection-reason" data-feedback="danger">
                    <strong>{t('سبب الرفض', 'Reason for rejection')}</strong>
                    <p dir="auto">{item.rejection_reason}</p>
                </div>}
            </li>)}</ul> : !suggestion && <p>{t('لا توجد طلبات إضافة.', 'No suggestions submitted.')}</p>}
            {suggestion && <form className="managed-insurance-suggestion" onSubmit={submitSuggestion}>
                <label>{t('اسم الشركة','Company name')}<input disabled={busy} required maxLength={120} value={suggestion.name} onChange={event => { setError(''); setSuggestion({ ...suggestion, name:event.target.value }); }} /></label>
                <button type="submit" className="today-primary" aria-busy={busy} disabled={busy}>{t('إرسال للموافقة','Submit for approval')}</button>
                {error && <Toast error>{error}</Toast>}
            </form>}
        </div>
    </>;
}
