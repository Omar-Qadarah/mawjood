const units = { tablet: 'قرص', tablets: 'قرص', capsule: 'كبسولة', capsules: 'كبسولة', ml: 'مل', g: 'غ' };

export function homeMedicineName(medicine, language) {
    return language === 'ar' ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
}

export function homeMedicineSpec(medicine, language) {
    const ar = language === 'ar';
    const quantity = Number(medicine.pack_size);
    const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', { maximumFractionDigits: 3 });
    const unit = medicine.pack_unit ?? '';
    const strength = medicine.strength_text ?? '';
    return [strength, quantity > 0 ? [number.format(quantity), ar ? units[unit.toLowerCase()] || unit : unit].filter(Boolean).join(' ') : '']
        .filter(Boolean).join(' · ');
}

export function homeMedicineHref(medicine, language) {
    if (!medicine) return '/reserve?lang=' + language;
    return '/reserve?' + new URLSearchParams({ lang: language, search: homeMedicineName(medicine, language), medicine_id: medicine.id });
}

