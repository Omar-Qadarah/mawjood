import { laravelSettings } from '../services/laravel.js';
export const arabic = laravelSettings.language === 'ar';
export const language = arabic ? 'ar' : 'en';

export const reservationStatuses = arabic
    ? { pending: 'بانتظار التأكيد', confirmed: 'مؤكد', completed: 'مكتمل', rejected: 'مرفوض', cancelled: 'ملغى', expired: 'منتهي' }
    : { pending: 'Awaiting confirmation', confirmed: 'Confirmed', completed: 'Completed', rejected: 'Declined', cancelled: 'Cancelled', expired: 'Expired' };

export const customerReservationStatuses = {
    ...reservationStatuses,
    pending: arabic ? 'بانتظار تأكيد الصيدلية' : 'Awaiting pharmacy confirmation',
    confirmed: arabic ? 'أكدت الصيدلية الحجز' : 'Confirmed by pharmacy',
    completed: arabic ? 'تم الاستلام' : 'Picked up',
};

export function pharmacyName(reservation) {
    return (arabic && reservation.pharmacy_ar) || reservation.pharmacy;
}

export function declineMessage(reservation) {
    if (!arabic || !reservation.decline_message) return reservation.decline_message;
    return {
        medicine_unavailable: 'الدواء غير متوفر',
        insufficient_stock: 'الكمية المتوفرة غير كافية',
        prescription_unverified: 'تعذّر التحقق من الوصفة الطبية',
        unable_to_fulfill: 'تعذّر تجهيز الحجز للاستلام',
    }[reservation.decline_reason_code] ?? 'رفضت الصيدلية الحجز. تواصل معها لمعرفة التفاصيل.';
}

const units = {
    tablet: 'قرص', tablets: 'أقراص', capsule: 'كبسولة', capsules: 'كبسولات', suspension: 'معلّق', syrup: 'شراب',
    solution: 'محلول', cream: 'كريم', ointment: 'مرهم', gel: 'جل', drops: 'قطرات', spray: 'بخاخ',
    bottle: 'زجاجة', tube: 'أنبوب', sachet: 'كيس', ampoule: 'أمبولة', vial: 'قارورة',
    mcg: 'ميكروغرام', mg: 'ملغ', g: 'غ', ml: 'مل', iu: 'وحدة دولية', per: 'لكل',
};

export function medicineName(item) {
    if (!arabic) return item.medicine_name_snapshot;

    const [name, ...packageDetails] = item.medicine_name_snapshot.split(' · ');
    return [item.medicine_name_ar || name, ...packageDetails.map(value => value
        .replace(/(\d)\.0+\b/g, '$1')
        .replace(/\b[a-z]+\b/gi, unit => Object.hasOwn(units, unit.toLowerCase()) ? units[unit.toLowerCase()] : unit))].join(' · ');
}

export function displayPrice(unitPrice, quantity = 1) {
    const packages = Number(quantity);
    if (!Number.isSafeInteger(packages) || packages < 1 || !/^\d+(\.\d{1,3})?$/.test(unitPrice)) return '—';
    const [whole, fraction = ''] = String(unitPrice).split('.');
    const mills = BigInt(whole + fraction.padEnd(3, '0')) * BigInt(packages);
    // Preserve a non-zero third decimal so the amount matches the JOD quote.
    if (mills % 10n) return (mills / 1000n) + '.' + String(mills % 1000n).padStart(3, '0');
    const cents = mills / 10n;
    return (cents / 100n) + '.' + String(cents % 100n).padStart(2, '0');
}

export function reservationDetailsUrl(id) {
    return '/my-reservations?' + new URLSearchParams({ reservation: id, lang: language });
}

export const reservationDateTime = new Intl.DateTimeFormat(arabic ? 'ar-JO' : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Amman',
});

export function reservationPrice(currency, amount, quantity = 1) {
    if (!currency || amount == null) return '—';
    return new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO', {
        style: 'currency', currency, maximumFractionDigits: 3,
    }).format(Number(amount) * quantity);
}

export function unavailableMedicineName(item) {
    const name = item.name?.trim();
    return name && name !== String(item.id) ? name : (arabic ? 'دواء غير متوفر' : 'Unavailable medicine');
}

export const draftsCopy = arabic ? {
    title: 'مسودة الحجز', history: 'حجوزاتي',
    unavailable: 'أدوية غير متوفرة', removeToSend: 'أزل الأدوية غير المتوفرة لمتابعة الحجز.',
    remove: 'إزالة', saveError: 'تعذّر تحديث المسودة في هذا المتصفح.',
    back: 'العودة إلى الصيدلية', browse: 'تصفّح الأدوية', loading: 'جارٍ التحقق من التوفر…',
    progress: 'خطوات الحجز', choose: 'اختيار الأدوية', review: 'المراجعة والإرسال', yourMedicines: 'أدويتك',
    reviewMedicines: 'راجع أدويتك', summary: 'ملخص الحجز', pickup: 'صيدلية الاستلام',
    reviewTotal: 'راجع المبلغ الإجمالي شاملاً رسوم الخدمة قبل الإرسال.',
    pay: 'ادفع في الصيدلية عند الاستلام.', total: 'مراجعة المبلغ', backToItems: 'العودة إلى الأدوية',
    quantity: 'الكمية', each: 'للعبوة', lineTotal: 'إجمالي الدواء', subtotal: 'المجموع الفرعي للأدوية',
    fee: 'رسوم خدمة موجود (٥٪)', due: 'المبلغ المستحق عند الاستلام',
} : {
    title: 'Reservation draft', history: 'My reservations',
    unavailable: 'Unavailable medicines', removeToSend: 'Remove the unavailable medicines to continue.',
    remove: 'Remove', saveError: 'This browser could not update the draft.',
    back: 'Back to pharmacy', browse: 'Browse medicines', loading: 'Checking pickup availability…',
    progress: 'Reservation progress', choose: 'Choose medicines', review: 'Review and confirm', yourMedicines: 'Your medicines',
    reviewMedicines: 'Review your medicines', summary: 'Reservation summary', pickup: 'Pickup pharmacy',
    reviewTotal: 'Review the total, including the service fee, before you confirm.',
    pay: 'Pay at the pharmacy when you collect your reservation.', total: 'Review total', backToItems: 'Back to items',
    quantity: 'Quantity', each: 'each', lineTotal: 'Line total', subtotal: 'Products subtotal',
    fee: 'Mawjood service fee (5%)', due: 'Total due at pickup',
};
