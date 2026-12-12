import { displayEmail } from '../../../resources/js/displayEmail.js';
const subjects = {
    Pharmacy: ['الصيدلية', 'Pharmacy', 'pharmacies'], Medicine: ['الدواء', 'Medicine', 'medicines'],
    InsuranceCompany: ['شركة التأمين', 'Insurance company', 'insurance'], Customer: ['العميل', 'Customer', 'customers'],
    Reservation: ['الحجز', 'Reservation', 'reservations'], ReviewRequest: ['طلب المراجعة', 'Review request', 'requests'],
    Prescription: ['الوصفة', 'Prescription'],
};

export const actorTypes = {
    named: ['مستخدم مسجّل', 'Named user'], system: ['النظام', 'System'], unrecorded: ['منفّذ غير مسجّل', 'Actor not recorded'],
};

const fields = {
    identity_state: ['حالة الهوية', 'Identity status'],
    name: ['الاسم', 'Name'], name_ar: ['الاسم بالعربية', 'Arabic name'], name_en: ['الاسم بالإنجليزية', 'English name'],
    email: ['البريد الإلكتروني', 'Email'], phone: ['رقم الهاتف', 'Phone'], status: ['الحالة', 'Status'], is_active: ['حالة التفعيل', 'Account status'],
    license_no: ['رقم الترخيص', 'Licence number'], address: ['العنوان', 'Address'], city: ['المدينة', 'City'],
    governorate: ['المحافظة', 'Governorate'], latitude: ['خط العرض', 'Latitude'], longitude: ['خط الطول', 'Longitude'],
    opening_hours: ['أوقات الدوام', 'Opening hours'], insurers: ['شركات التأمين', 'Insurance companies'],
    profile_photo: ['صورة الملف', 'Profile photo'], cover_photo: ['صورة الغلاف', 'Cover photo'], package_photo: ['صورة العبوة', 'Package photo'],
    generic_name_ar: ['الاسم العلمي بالعربية', 'Arabic generic name'], generic_name_en: ['الاسم العلمي بالإنجليزية', 'English generic name'],
    brand_name: ['العلامة التجارية', 'Brand'], manufacturer_name: ['الشركة المصنّعة', 'Manufacturer'], route: ['طريقة الإعطاء', 'Route'],
    dosage_form: ['الشكل الدوائي', 'Dosage form'], strength_text: ['التركيز', 'Strength'], ingredients: ['المواد الفعالة والتركيزات', 'Ingredients and strengths'],
    pack_size: ['حجم العبوة', 'Pack size'], pack_unit: ['وحدة العبوة', 'Pack unit'], dispensing_class: ['تصنيف الصرف', 'Dispensing class'],
    catalog_status: ['حالة الإدراج', 'Catalog status'], barcode: ['الرمز الشريطي', 'Barcode'],
    jfda_registration_no: ['رقم تسجيل الدواء', 'Registration number'], registration_status: ['حالة التسجيل', 'Registration status'],
    registration_expiry: ['انتهاء التسجيل', 'Registration expiry'], official_price: ['السعر الرسمي', 'Official price'],
    currency: ['العملة', 'Currency'], official_price_effective_date: ['تاريخ سريان السعر', 'Price effective date'],
    decline_reason_code: ['سبب الرفض', 'Decline reason'], rejection_reason: ['سبب الرفض', 'Rejection reason'],
    type: ['نوع الطلب', 'Request type'], pharmacy_id: ['معرّف الصيدلية', 'Pharmacy ID'], insurance_company_id: ['معرّف شركة التأمين', 'Insurer ID'],
};

const values = {
    identified: ['معروف الهوية', 'Identified'], anonymized: ['مجهول الهوية', 'Anonymized'],
    pending: ['قيد المراجعة', 'Pending'], approved: ['مقبول', 'Approved'], rejected: ['مرفوض', 'Rejected'],
    active: ['نشط', 'Active'], inactive: ['غير نشط', 'Inactive'], suspended: ['موقوف', 'Suspended'],
    listed: ['مدرج', 'Listed'], unlisted: ['غير مدرج', 'Unlisted'], confirmed: ['مؤكّد', 'Confirmed'],
    completed: ['تم الاستلام', 'Picked up'], cancelled: ['ملغى', 'Cancelled'], expired: ['منتهي الصلاحية', 'Expired'],
    attached: ['صورة مرفقة', 'Image attached'], replaced: ['صورة مستبدلة', 'Image replaced'],
    medicine_unavailable: ['الدواء غير متوفر', 'Medicine unavailable'], insufficient_stock: ['الكمية غير كافية', 'Insufficient stock'],
    prescription_unverified: ['تعذّر التحقق من الوصفة', 'Prescription could not be verified'],
    unable_to_fulfill: ['تعذّر تنفيذ الحجز', 'Unable to fulfill pickup'], other: ['أخرى', 'Other'],
    pharmacy_registration: ['تسجيل صيدلية', 'Pharmacy registration'], pharmacy_update: ['تعديل الصيدلية', 'Pharmacy update'],
    insurance_company: ['إضافة شركة تأمين', 'Insurance company request'],
};
const localized = (copy, language) => copy?.[language === 'ar' ? 0 : 1];

export const auditAction = (event, language) => localized(event.action_label, language) || event.action.replace(/[._]/g, ' ');
export const auditActor = (event, language) => event.actor_type === 'named' ? event.actor : localized(actorTypes[event.actor_type], language) || '—';
export const auditField = (key, language) => localized(fields[key], language) || key;
export const auditSection = event => subjects[event.subject_type]?.[2];
// Show a stable record reference for old placeholder names without rewriting audit history.
const placeholder = value => /\b(?:demo|test)\b|تجريب|اختبار المتصفح/i.test(value);

export function auditSubject(event, language) {
    const name = event['subject_name_' + language] || event.subject_name_ar || event.subject_name_en;
    if (name && !placeholder(name)) return name;
    return (localized(subjects[event.subject_type], language) || event.subject_type) + ' #' + event.subject_id;
}

export function auditValue(value, field, event, language, days) {
    const arabic = language === 'ar';
    if (value === null || value === undefined || value === '') return '—';
    if (field === 'email') return displayEmail(value);
    if (['name_ar', 'name_en', 'license_no'].includes(field) && placeholder(value)) {
        return arabic ? 'قيمة سابقة محجوبة' : 'Previous value hidden';
    }
    if (typeof value === 'boolean') return localized(values[value ? 'active' : 'inactive'], language);
    if (Array.isArray(value)) {
        return value.length ? value.map(entry => {
            if (field === 'opening_hours') return [entry.date || days[entry.day]?.[arabic ? 0 : 1] || entry.day, [entry.opens_at, entry.closes_at].filter(Boolean).join(' – ')].filter(Boolean).join(' · ');
            const name = entry['name_' + language] || entry.name_ar || entry.name_en || entry.name || (entry.id ? '#' + entry.id : '—');
            if (field === 'insurers' && placeholder(name)) return (arabic ? 'شركة تأمين #' : 'Insurer #') + entry.id;
            if (field !== 'ingredients') return name;
            const strength = [entry.strength_value, entry.strength_unit].filter(part => part != null).join(' ');
            const per = [entry.per_value, entry.per_unit].filter(part => part != null).join(' ');
            return name + (strength ? ' · ' + strength : '') + (per ? (arabic ? ' لكل ' : ' per ') + per : '');
        }) : '—';
    }
    if (field === 'status' && value === 'pending' && event.subject_type === 'Reservation') return arabic ? 'بانتظار الرد' : 'Awaiting response';
    if (['status', 'identity_state', 'catalog_status', 'decline_reason_code', 'type', 'profile_photo', 'cover_photo', 'package_photo'].includes(field)) {
        return localized(values[value], language) || String(value);
    }
    return String(value);
}

