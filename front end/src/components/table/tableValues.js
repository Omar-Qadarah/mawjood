export function normalizeTableText(value) {
    return String(value ?? '').replace(/\p{Bidi_Control}/gu, '')
        .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)).trim().toLowerCase();
}

const collators = {
    ar: new Intl.Collator('ar-JO', { numeric: true }),
    en: new Intl.Collator('en', { numeric: true }),
};

export function tableSort({ sort, direction }, fields) {
    if (!fields.includes(sort)) return { sort: '', direction: '', order: 0 };
    return direction === 'desc'
        ? { sort, direction, order: -1 }
        : { sort, direction: 'asc', order: 1 };
}

export function sortRows(items, accessor, order, language) {
    if (!order) return items;
    const collator = collators[language] ?? collators.en;
    const keyed = items.map(item => ({ item, value: accessor(item) }));
    keyed.sort(({ value: x }, { value: y }) => {
        return order * (typeof x === 'string' ? collator.compare(x, y) : x - y);
    });
    return keyed.map(entry => entry.item);
}
