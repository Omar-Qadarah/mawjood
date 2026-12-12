export function normalizeTableText(value) {
    return String(value ?? '').replace(/\p{Bidi_Control}/gu, '')
        .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)).trim().toLowerCase();
}

export function sortRows(items, accessor, order, language) {
    if (!order) return items;
    const collator = new Intl.Collator(language === 'ar' ? 'ar-JO' : 'en', { numeric: true });
    return [...items].sort((a, b) => {
        const x = accessor(a);
        const y = accessor(b);
        return order * (typeof x === 'string' ? collator.compare(x, y) : x - y);
    });
}
