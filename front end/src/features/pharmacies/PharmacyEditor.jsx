import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { displayEmail, isPlaceholderEmail } from '../../displayEmail.js';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { citiesByRegion, cityLabel, days, regionLabel, weeklySlots } from './pharmacyData.js';
import PharmacyPhotoField from './PharmacyPhotoField.jsx';
import TimeField from '../../components/fields/TimeField.jsx';

const Map = lazy(() => import('./PharmacyLocationMap.jsx'));
const blankSlot = day => ({ day, opens_at: '', closes_at: '' });

export default function PharmacyEditor({ language, theme, site, review, companies, onSave, onClose, inline = false, admin = false, companiesLoading = false, companiesError = false, onRetryCompanies }) {
    const index = language === 'ar' ? 0 : 1;
    const t = (ar,en) => index ? en : ar;
    const proposed = review?.can_resubmit ? review.proposed_data : null;
    const source = { ...site, ...proposed };
    const keepEmail = isPlaceholderEmail(source.email);
    const [form, setForm] = useState(() => keepEmail ? { ...source, email: '' } : source);
    const [hours, setHours] = useState(() => weeklySlots(source.opening_hours));
    const [files, setFiles] = useState({});
    const [remove, setRemove] = useState({});
    const [pickInsurer, setPickInsurer] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [errorField, setErrorField] = useState('');
    const dialog = useRef(null);
    const formElement = useRef(null);
    const title = useId();

    useEffect(() => { if (!inline) dialog.current?.showModal(); }, [inline]);

    function set(values) { setForm(previous => ({ ...previous, ...values })); }
    function field(key, name, props = {}) {
        return <label><span>{name}</span><input {...props} name={key} aria-invalid={errorField === key || undefined} value={form[key] ?? ''} onChange={event => set({ [key]: event.target.value })} /></label>;
    }
    function setHour(day, position, key, value) {
        setHours(previous => {
            const slots = previous.filter(item => item.day === day);
            if (!slots.length) slots.push(blankSlot(day));
            slots[position] = { ...slots[position], [key]: value };
            return [...previous.filter(item => item.day !== day), ...slots];
        });
    }
    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        setError('');
        setErrorField('');
        const finalHours = hours.filter(slot => slot.opens_at || slot.closes_at);
        if (finalHours.some(slot => !slot.opens_at || !slot.closes_at)) {
            setError(t('أدخل وقت الفتح والإغلاق لكل فترة.', 'Enter an opening and closing time for each interval.'));
            return;
        }
        const keys = ['name_ar','name_en','governorate','city','address','phone','latitude','longitude'];
        if (admin || !site || review?.type === 'pharmacy_registration' && review.can_resubmit) keys.push('license_no');
        if (admin) keys.push('email');
        if (admin && !site) keys.push('owner_email');
        const payload = {};
        for (const key of keys) {
            const value = String(form[key] ?? '').trim();
            if (key === 'email' && keepEmail && !value) continue;
            if (key === 'governorate' && !value) continue;
            if (!site || value !== String(source[key] ?? '')) payload[key] = value || null;
        }
        const canonical = list => JSON.stringify([...list].sort((a,b) => String(a.day ?? a.date).localeCompare(String(b.day ?? b.date)) || a.opens_at.localeCompare(b.opens_at)));
        if (!site || canonical(finalHours) !== canonical(weeklySlots(source.opening_hours))) payload.opening_hours = finalHours;
        const insurerIds = (form.insurer_ids || []).map(Number).sort((a,b) => a-b);
        if (!companiesLoading && !companiesError && (!site || JSON.stringify(insurerIds) !== JSON.stringify((source.insurer_ids || []).map(Number).sort((a,b) => a-b)))) payload.insurer_ids = insurerIds;
        if (!site && pickInsurer && form.insurance_suggestion?.trim()) payload.insurance_suggestion = form.insurance_suggestion.trim();
        for (const [key, value] of Object.entries(remove)) if (value) payload['remove_' + key + '_photo'] = true;
        setBusy(true);
        try { await onSave(payload, files); }
        catch (exception) {
            if (admin) {
                const field = Object.keys(exception.validationErrors ?? {})[0]?.split('.')[0] ?? '';
                const validation = {
                    owner_email: t('أدخل بريد حساب عميل نشط ليكون مالكًا للصيدلية.', 'Enter the email of an existing active customer account.'),
                    license_no: t('تحقّق من رقم الترخيص. يجب أن يكون فريدًا.', 'Check that the licence number is unique.'),
                    name_ar: t('أدخل اسم الصيدلية بحروف عربية.', 'Enter the pharmacy name using Arabic letters.'),
                    name_en: t('أدخل اسم الصيدلية بحروف إنجليزية.', 'Enter the pharmacy name using English letters.'),
                    city: t('اختر مدينة ضمن المحافظة المحددة.', 'Choose a city within the selected governorate.'),
                    phone: t('أدخل رقم هاتف أردنيًا صالحًا.', 'Enter a valid Jordanian phone number.'),
                    opening_hours: t('تحقّق من أوقات الدوام وتأكد من عدم تداخلها.', 'Check the opening hours for overlapping or invalid intervals.'),
                    insurer_ids: t('تحقّق من شركات التأمين المحدّدة.', 'Check the selected insurance companies.'),
                };
                setErrorField(field);
                setError(language === 'en' && exception.status === 422 ? exception.message : validation[field]
                    || (exception.status === 409 ? t('تعذّر حفظ التغييرات. تحقّق من ارتباط الصيدلية بمالك نشط ومن البيانات المحدّدة.', 'Could not save. Check the pharmacy’s active owner and selected data.')
                        : t('تعذّر حفظ بيانات الصيدلية. تحقّق من البيانات وحاول مرة أخرى.', 'Could not save pharmacy details. Check the form and try again.')));
                requestAnimationFrame(() => formElement.current?.elements.namedItem(field)?.focus());
                return;
            }
            const conflict = exception.message?.includes('already pending');
            setError(conflict ? t('يوجد طلب مماثل في انتظار قرار مسؤول النظام.', 'A similar request is already awaiting a decision.')
                : exception.message?.includes('at least one') ? t('عدّل حقلًا واحدًا على الأقل قبل الإرسال.', 'Change at least one field before submitting.')
                    : (language === 'en' && exception.message) || t('تعذّر إرسال الطلب. تحقّق من البيانات وحاول مرة أخرى.', 'Could not submit the request.'));
        } finally { setBusy(false); }
    }
    function close(event) {
        if (busy) { event?.preventDefault(); return; }
        onClose();
    }

    const Editor = inline ? 'section' : 'dialog';
    const closeOnBackdrop = inline ? undefined : event => {
        if (event.target !== dialog.current) return;
        const rect = dialog.current.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(event);
    };

    return <Editor className={inline ? 'managed-editor-inline' : 'managed-editor'} ref={dialog} aria-labelledby={inline ? undefined : title} onCancel={inline ? undefined : close} onClick={closeOnBackdrop}>
        {!inline && <header><h3 id={title}>{!site ? t('إضافة صيدلية','Add pharmacy') : review?.can_resubmit ? t('تعديل وإعادة الإرسال','Edit and resubmit') : t('تعديل بيانات الصيدلية','Edit pharmacy details')}</h3>
            <button type="button" className="today-outline" disabled={busy} onClick={close}>{t('إغلاق','Close')}</button></header>}
        <form ref={formElement} onSubmit={submit}>
            <div className="managed-form-scroll" inert={busy}>
                {review?.can_resubmit && review.rejection_reason && <div className="managed-rejection-reason" data-feedback="danger">
                    <strong>{t('سبب الرفض', 'Reason for rejection')}</strong>
                    <p dir="auto">{review.rejection_reason}</p>
                </div>}
                <div className="managed-field-grid">
                    {field('name_ar', t('الاسم بالعربية','Arabic name'), { required:true, dir:'rtl', maxLength:150 })}
                    {field('name_en', t('الاسم بالإنجليزية','English name'), { required:true, dir:'ltr', maxLength:150 })}
                    {(admin || !site || review?.type === 'pharmacy_registration' && review.can_resubmit) && field('license_no', t('رقم الترخيص','License number'), { required:true, maxLength:100, dir:'ltr' })}
                    {admin && !site && field('owner_email', t('البريد الإلكتروني للمالك','Owner email'),
                        { type:'email', required:true, maxLength:190, dir:'ltr' })}
                </div>
                <fieldset><legend>{t('صور الصيدلية','Pharmacy photos')}</legend><div className="managed-field-grid managed-photos">
                    {['profile','cover'].map(kind => <PharmacyPhotoField key={kind} kind={kind} language={language} current={source[kind + '_photo_url']}
                        onChange={(file, deleted) => { setFiles(value => ({ ...value, [kind]: file })); setRemove(value => ({ ...value, [kind]: deleted })); }} />)}
                </div></fieldset>
                <fieldset><legend>{t('الموقع','Location')}</legend>
                    <Suspense fallback={<div className="managed-location-map"><Skeleton variant="detail" /></div>}><Map language={language} theme={theme} value={form} onLocation={set} /></Suspense>
                    <div className="managed-field-grid">
                        <label><span>{t('المحافظة','Governorate')}</span><select name="governorate" required value={form.governorate || ''} onChange={event => set({ governorate:event.target.value, city:'' })}>
                            <option value="">{t('اختر محافظة','Choose a governorate')}</option>
                            {Object.keys(citiesByRegion).map(region => <option key={region} value={region}>{regionLabel(region,language)}</option>)}
                        </select></label>
                        <label><span>{t('المدينة','City')}</span><select name="city" required value={form.city || ''} onChange={event => set({ city:event.target.value })} disabled={!form.governorate}>
                            <option value="">{t('اختر مدينة','Choose a city')}</option>
                            {[...new Set([...(citiesByRegion[form.governorate]?.cities || []), ...(form.city ? [form.city] : [])])].map(city => <option key={city} value={city}>{cityLabel(city,language)}</option>)}
                        </select></label>
                        {field('address',t('العنوان','Address'),{required:true,maxLength:255})}
                        {field('phone',t('رقم الهاتف','Phone number'),{type:'tel',dir:'ltr',maxLength:30})}
                        {admin && field('email',t('البريد الإلكتروني للصيدلية','Pharmacy email'),{type:'email',dir:'ltr',maxLength:190,placeholder:keepEmail ? displayEmail(source.email) : undefined})}
                        {field('latitude',t('خط العرض','Latitude'),{required:true,type:'number',step:'any',min:29,max:33.5,dir:'ltr'})}
                        {field('longitude',t('خط الطول','Longitude'),{required:true,type:'number',step:'any',min:34.9,max:39.4,dir:'ltr'})}
                    </div>
                </fieldset>
                <fieldset><legend>{t('أوقات الدوام','Opening hours')}</legend>
                    <p>{t('اترك حقلَي الفتح والإغلاق فارغين في أيام الإغلاق.', 'Leave both times blank for a closed day.')}</p>
                    {Object.entries(days).map(([day, names]) => <div className="managed-day" key={day}>
                        {(hours.filter(slot => slot.day === day).length ? hours.filter(slot => slot.day === day) : [blankSlot(day)]).map((slot, position) =>
                            <div className="managed-hours-row" key={position}>
                                <span>{position === 0 ? names[index] : ''}</span>
                                <TimeField language={language} label={names[index] + ' · ' + t('يفتح','Opens')} value={slot.opens_at}
                                    onChange={value => setHour(day, position, 'opens_at', value)} />
                                <TimeField language={language} label={names[index] + ' · ' + t('يغلق','Closes')} value={slot.closes_at}
                                    allowEndOfDay onChange={value => setHour(day, position, 'closes_at', value)} />
                            </div>)}
                    </div>)}
                </fieldset>
                <fieldset><legend>{t('شركات التأمين','Insurance companies')}</legend>
                    {companiesLoading ? <Skeleton variant="compact" label={t('جارٍ تحميل شركات التأمين…','Loading insurance companies…')} />
                    : companiesError ? <div><Toast error>{t('تعذّر تحميل شركات التأمين.','Could not load insurance companies.')}</Toast>
                        <button type="button" className="today-outline" onClick={onRetryCompanies}>{t('إعادة المحاولة','Try again')}</button></div>
                    : companies.length ? <div className="managed-insurers">{companies.map(company => <label key={company.id}>
                        <input type="checkbox" checked={(form.insurer_ids || []).includes(company.id)} onChange={event => {
                            const ids = form.insurer_ids || [];
                            set({ insurer_ids: event.target.checked ? [...ids,company.id] : ids.filter(id => id !== company.id) });
                        }} /><span>{company.name}</span></label>)}</div>
                        : <p>{t('لا توجد شركات تأمين متاحة.', 'No insurance companies available.')}</p>}
                    {!admin && !site && <><button type="button" className="today-outline" aria-expanded={pickInsurer} onClick={() => setPickInsurer(!pickInsurer)}>
                        {t('طلب إضافة شركة تأمين','Suggest an insurer')}</button>
                        {pickInsurer && <div className="managed-field-grid">
                            {field('insurance_suggestion',t('اسم الشركة','Company name'),{maxLength:120})}
                        </div>}</>}
                </fieldset>
            </div>
            <footer className="managed-editor-footer">
                {error ? <Toast error onDismiss={() => setError('')}>{error}</Toast> : !admin && <p>{t('تُطبّق التغييرات بعد موافقة مسؤول النظام.', 'Changes take effect after admin approval.')}</p>}
                <button type="submit" className="today-primary" disabled={busy}>{admin ? (busy ? t('جارٍ الحفظ…','Saving…') : t('حفظ','Save')) : (busy ? t('جارٍ الإرسال','Submitting') : t('إرسال للموافقة','Submit for approval'))}</button>
            </footer>
        </form>
    </Editor>;
}
