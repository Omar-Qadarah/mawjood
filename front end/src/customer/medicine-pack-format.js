const arabicUnits = { mg: 'ملغ', mcg: 'ميكروغرام', g: 'غ', ml: 'مل', tablet: 'قرص', capsule: 'كبسولة', dose: 'جرعة', lozenge: 'قرص مصّ' };
const englishPackUnits = { tablet: 'tablets', capsule: 'capsules', dose: 'doses', lozenge: 'lozenges' };

export function medicinePackFormatters(language) {
    const ar = language === 'ar';
    const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', { maximumFractionDigits: 4 });
    const unit = value => (ar ? arabicUnits[value?.toLowerCase()] : null) ?? value ?? '';
    const strengthFor = pack => {
        if (pack?.strength_text) return ar
            ? pack.strength_text.replace(/(\d+(?:\.\d+)?)\s*(mcg|mg|ml|g)\b/gi, (_, value, measure) =>
                value.replace(/\d/g, digit => '٠١٢٣٤٥٦٧٨٩'[digit]).replace('.', '٫') + ' ' + unit(measure))
                .replace(/\bper\s+(?:(tablet|capsule|dose|lozenge|g|ml)\b|(?=[٠-٩]))/gi, (_, form) => 'لكل ' + unit(form))
            : pack.strength_text;
        return (pack?.ingredients ?? []).filter(ingredient => ingredient.strength_value != null).map(ingredient => {
            const dose = [number.format(Number(ingredient.strength_value)), unit(ingredient.strength_unit)].filter(Boolean).join(' ');
            return ingredient.per_value != null
                ? dose + ' / ' + [number.format(Number(ingredient.per_value)), unit(ingredient.per_unit)].filter(Boolean).join(' ')
                : dose;
        }).join(ar ? '، ' : ', ');
    };
    const sizeFor = pack => {
        if (pack?.pack_size == null) return '';
        const count = Number(pack.pack_size);
        const label = !ar && count !== 1 ? englishPackUnits[pack.pack_unit] ?? unit(pack.pack_unit) : unit(pack.pack_unit);
        return [number.format(count), label].filter(Boolean).join(' ');
    };
    return { strengthFor, sizeFor };
}
