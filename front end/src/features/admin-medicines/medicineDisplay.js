export const formGroups = {
    tablet: ['أقراص', 'Tablets'], capsule: ['كبسولات', 'Capsules'], liquid: ['سوائل', 'Liquid'], other: ['أشكال أخرى', 'Other forms'],
};

export const catalogVisibilities = { listed: ['مدرج', 'Listed'], unlisted: ['غير مدرج', 'Unlisted'] };
const formLabels = {
    tablet: ['قرص', 'Tablet'], tablets: ['أقراص', 'Tablets'], 'chewable tablet': ['قرص قابل للمضغ', 'Chewable tablet'],
    capsule: ['كبسولة', 'Capsule'], capsules: ['كبسولات', 'Capsules'],
    suspension: ['معلّق', 'Suspension'], solution: ['محلول', 'Solution'], syrup: ['شراب', 'Syrup'],
    liquid: ['سائل', 'Liquid'], inhaler: ['بخاخ استنشاق', 'Inhaler'], spray: ['بخاخ', 'Spray'],
    'nasal spray': ['بخاخ أنفي', 'Nasal spray'], cream: ['كريم', 'Cream'], gel: ['هلام', 'Gel'],
    ointment: ['مرهم', 'Ointment'], shampoo: ['شامبو', 'Shampoo'], lozenge: ['قرص مصّ', 'Lozenge'],
    drops: ['قطرات', 'Drops'], injection: ['حقن', 'Injection'], suppository: ['تحميلة', 'Suppository'],
    'oral drops': ['قطرات فموية', 'Oral drops'], 'oral solution': ['محلول فموي', 'Oral solution'],
    'oral suspension': ['معلّق فموي', 'Oral suspension'],
};
const units = {
    mg: 'ملغ', g: 'غ', mcg: 'ميكروغرام', ml: 'مل', iu: 'وحدة دولية', dose: 'جرعة', doses: 'جرعات',
    tablet: 'قرص', tablets: 'أقراص', capsule: 'كبسولة', capsules: 'كبسولات', bottle: 'زجاجة',
    tube: 'أنبوب', vial: 'قارورة', sachet: 'كيس', lozenge: 'قرص مصّ', lozenges: 'أقراص مصّ',
};
const policy = {
    oral: ['عن طريق الفم', 'Oral'], topical: ['موضعي', 'Topical'], inhalation: ['استنشاق', 'Inhalation'],
    nasal: ['أنفي', 'Nasal'], rx: ['بوصفة طبية', 'Prescription only'], otc: ['دون وصفة طبية', 'Over the counter'],
    active: ['ساري', 'Active'], registered: ['مسجّل', 'Registered'], expired: ['منتهي', 'Expired'],
};

export function localized(labels, language) {
    return labels?.[language === 'ar' ? 0 : 1];
}

export const medicineName = (row, language) => row?.['name_' + language] || row?.name_en || row?.name_ar || '—';
export const visibility = row => ['listed', 'active'].includes(row.catalog_status) ? 'listed' : 'unlisted';
export const medicineForm = (value, language) => localized(formLabels[value?.toLowerCase()], language) || value;
export const medicinePolicy = (value, language) => localized(policy[value?.toLowerCase()], language) || value;

function unit(value, language) {
    if (!value) return '';
    return language === 'ar' ? units[value.toLowerCase()] || value : value;
}

const quantityOptions = { useGrouping: false, maximumFractionDigits: 4 };
const arabicQuantity = new Intl.NumberFormat('ar-JO', quantityOptions);
const englishQuantity = new Intl.NumberFormat('en', quantityOptions);

export function quantity(value, language) {
    return (language === 'ar' ? arabicQuantity : englishQuantity).format(value);
}

export function packageLabel(row, language) {
    if (row.pack_size == null) return row.pack_unit || '—';
    return [quantity(row.pack_size, language), unit(row.pack_unit, language)].filter(Boolean).join(' ');
}

export function componentStrength(component, language) {
    if (component.strength_value == null) return '—';
    const strength = [quantity(component.strength_value, language), unit(component.strength_unit, language)].filter(Boolean).join(' ');
    if (component.per_value == null || !component.per_unit) return strength;
    return strength + (language === 'ar' ? ' لكل ' : ' per ') + quantity(component.per_value, language) + ' ' + unit(component.per_unit, language);
}

export function medicineStrength(row, language) {
    return row.ingredients?.some(item => item.strength_value != null)
        ? row.ingredients.map(item => componentStrength(item, language)).filter(value => value !== '—').join(' + ')
        : row.strength_text || '—';
}

