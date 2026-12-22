import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import { catalogVisibilities, componentStrength, localized, medicineForm, medicineName, medicinePolicy, medicineStrength, packageLabel, visibility } from './medicineDisplay.js';

export default function AdminMedicineDetails({ id, row, result, language, expanded, onClose, onExpand, onRetry, onEdit }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const title = useRef(null);
    const imageTrigger = useRef(null);
    const photo = useRef(null);
    const photoTitle = useId();
    const [failedPhoto, failPhoto] = useState(null);
    const item = result.data?.data;
    const identity = item ?? row;
    const label = t('صورة عبوة الدواء', 'Medicine package image');
    const catalog = identity && visibility(identity);
    const locale = t('ar-JO', 'en-GB');

    useEffect(() => { title.current?.focus({ preventScroll: true }); }, [id]);

    function date(value) {
        return value && new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
    }

    function price(medicine) {
        if (medicine.official_price == null) return null;
        const amount = Number(medicine.official_price);
        if (!medicine.currency || !/^[A-Z]{3}$/i.test(medicine.currency)) return new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(amount);
        return new Intl.NumberFormat(locale, { style: 'currency', currency: medicine.currency, currencyDisplay: 'code', maximumFractionDigits: 3 }).format(amount);
    }

    const fields = item ? [
        [t('العبوة', 'Package'), packageLabel(item, language)],
        [t('الاسم بالعربية', 'Arabic name'), item.name_ar],
        [t('الاسم بالإنجليزية', 'English name'), item.name_en],
        [t('الاسم العلمي', 'Generic name'), item['generic_name_' + language] || item.generic_name_en || item.generic_name_ar],
        [t('العلامة التجارية', 'Brand'), item.brand_name],
        [t('الشركة المصنّعة', 'Manufacturer'), item.manufacturer_name],
        [t('الشكل الدوائي', 'Dosage form'), medicineForm(item.dosage_form, language)],
        [t('طريقة الاستعمال', 'Route'), medicinePolicy(item.route, language)],
        [t('التركيز', 'Strength'), medicineStrength(item, language)],
        [t('الرمز الشريطي', 'Barcode'), item.barcode],
        [t('رقم تسجيل الدواء', 'Registration number'), item.jfda_registration_no],
        [t('حالة التسجيل', 'Registration status'), medicinePolicy(item.registration_status, language)],
        [t('انتهاء التسجيل', 'Registration expiry'), date(item.registration_expiry)],
        [t('السعر الرسمي', 'Official price'), price(item)],
        [t('تاريخ سريان السعر', 'Price effective date'), date(item.official_price_effective_date)],
        [t('تصنيف الصرف', 'Dispensing class'), medicinePolicy(item.dispensing_class, language)],
    ].filter(([, value]) => value != null && value !== '') : [];

    return <aside className="admin-panel admin-review-details admin-medicine-details" aria-labelledby="admin-medicine-detail-title">
        <header className="admin-review-detail-heading">
            <div>
                <h2 id="admin-medicine-detail-title" ref={title} tabIndex={-1}><bdi>{identity ? medicineName(identity, language) : '#' + id}</bdi></h2>
                {catalog && <span className="admin-review-badge" data-status={catalog}>{localized(catalogVisibilities[catalog], language)}</span>}
                {identity && <span><bdi>{packageLabel(identity, language)}</bdi></span>}
            </div>
            <div className="admin-review-detail-controls">
                <button type="button" className="admin-outline admin-icon-button admin-medicine-expand" onClick={onExpand}
                    aria-label={expanded ? t('استعادة حجم التفاصيل', 'Restore detail size') : t('توسيع التفاصيل', 'Expand details')}>
                    <AdminIcon name={expanded ? 'minimize' : 'maximize'} />
                </button>
                <button type="button" className="admin-outline admin-icon-button" onClick={onClose} aria-label={t('إغلاق التفاصيل', 'Close details')}><AdminIcon name="close" /></button>
            </div>
        </header>
        <div className="admin-review-detail-body" aria-busy={result.loading || undefined}>
            {result.loading && <Skeleton variant="detail" label={t('جارٍ تحميل تفاصيل الدواء…', 'Loading details…')} />}
            {result.error && <div>
                {result.error.status === 404 ? <p role="alert">{t('هذا الدواء غير متاح.', 'This medicine is unavailable.')}</p> : <Toast error>{t('تعذّر تحميل التفاصيل.', 'Could not load details.')}</Toast>}
                {result.error.status !== 404 && <button type="button" className="admin-outline" onClick={onRetry}>{t('إعادة المحاولة', 'Try again')}</button>}
            </div>}
            {item && <>
                {item.package_photo_url && failedPhoto !== item.package_photo_url
                    ? <button type="button" className="admin-medicine-photo" aria-label={label} aria-haspopup="dialog" ref={imageTrigger}
                        onClick={() => photo.current.showModal()}><img src={item.package_photo_url} alt={label} width={440} height={190} onError={() => failPhoto(item.package_photo_url)} /></button>
                    : <div className="admin-medicine-no-photo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="9" cy="9" r="2" /><path d="m21 16-5-5L6 21" /></svg>{t('لا توجد صورة للعبوة.', 'No package image.')}</div>}
                <section><div className="admin-medicine-details-actions">
                    <h3>{t('بيانات العبوة', 'Package details')}</h3>
                    <button type="button" className="admin-outline" aria-haspopup="dialog" onClick={event => onEdit(event, item)}>
                        <AdminIcon name="pencil" />{t('تعديل الدواء', 'Edit medicine')}
                    </button>
                </div>
                    <dl className="admin-review-context">{fields.map(([key, value]) => <div key={key}><dt>{key}</dt><dd><bdi>{value}</bdi></dd></div>)}</dl>
                </section>
                <section><h3>{t('المواد الفعالة والتركيزات', 'Active ingredients and strengths')}</h3>
                    {item.ingredients?.length ? <dl className="admin-review-context">{item.ingredients.map(component => <div key={component.id}>
                        <dt><bdi>{medicineName(component, language)}</bdi></dt><dd><bdi>{componentStrength(component, language)}</bdi></dd>
                    </div>)}</dl> : <p className="admin-medicine-no-ingredients">{t('لا توجد مواد فعالة مسجّلة.', 'No active ingredients are recorded.')}</p>}
                </section>
            </>}
        </div>
        {item?.package_photo_url && failedPhoto !== item.package_photo_url && <dialog className="admin-dialog admin-medicine-image-dialog" ref={photo} aria-labelledby={photoTitle}
            onClose={() => imageTrigger.current?.focus({ preventScroll: true })} onClick={event => {
                if (event.target !== event.currentTarget) return;
                const box = photo.current.getBoundingClientRect();
                if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) photo.current.close();
            }}>
            <header><h3 id={photoTitle}>{label}</h3><button type="button" className="admin-outline admin-icon-button" aria-label={t('إغلاق الصورة', 'Close image')}
                onClick={() => photo.current.close()}><AdminIcon name="close" /></button></header>
            {item?.package_photo_url && <img src={item.package_photo_url} alt={label} width={680} height={480} loading="lazy" />}
        </dialog>}
    </aside>;
}

