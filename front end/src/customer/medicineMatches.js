function normalize(value) {
    return value.toLowerCase().replace(/[\u064b-\u065fـ]/g, '').replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
}

// Allow one missing, extra, replaced or transposed letter.
function close(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    if (a.length < b.length) return close(b, a);
    let i = 0;
    while (i < b.length && a[i] === b[i]) i++;
    if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
    return a.slice(i + 1) === b.slice(i + 1)
        || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

const index = new WeakMap();

function lookup(item) {
    if (!index.has(item)) {
        const names = [item.en, item.ar].filter(Boolean).map(normalize);
        const fields = [...names, ...(item.aliases ?? item.generic).filter(Boolean).map(normalize)];
        const spellings = (item.aliases ? names : fields).flatMap(name => [name, ...name.split(' ')]);
        index.set(item, { names, fields, spellings });
    }
    return index.get(item);
}

export function medicineMatches(items, text, language) {
    const query = normalize(text);
    if (query.length < 2) return [];
    const results = [];
    for (const item of items) {
        const term = item[language] || item.en || item.ar;
        if (!term) continue;
        const { names, fields, spellings } = lookup(item);
        const rank = names.some(name => name.startsWith(query)) ? 0
            : fields.some(name => name.includes(query)) ? 1
            : query.length >= 4 && spellings.some(word => close(query, word)) ? 2 : -1;
        if (rank >= 0) results.push({ ...item, term, rank });
    }
    const exact = results.some(row => row.rank < 2);
    return results.filter(row => !exact || row.rank < 2)
        .sort((a, b) => a.rank - b.rank || a.term.length - b.term.length).slice(0, 5);
}
