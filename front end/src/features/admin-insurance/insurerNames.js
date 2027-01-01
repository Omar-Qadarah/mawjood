export function insurerNames(insurer) {
    const name = insurer?.name ?? '';
    if (insurer?.name_ar || insurer?.name_en) {
        return { name_ar: insurer.name_ar ?? '', name_en: insurer.name_en ?? '' };
    }

    if (/\p{Script=Arabic}/u.test(name)) return { name_ar: name, name_en: '' };
    if (/\p{Script=Latin}/u.test(name)) return { name_ar: '', name_en: name };
    return { name_ar: '', name_en: '' };
}

export function insurerNameMap(companies, language) {
    return new Map(companies.map(item => [item.id, insurerDisplayName(item, language)]));
}

export function insurerDisplayName(insurer, language) {
    return insurerNames(insurer)['name_' + language] || insurer.name;
}

