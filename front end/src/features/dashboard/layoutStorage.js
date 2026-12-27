// The previous preference belonged to the whole browser. Adopt it once per role.
function scopedKey(key) {
    const id = window.mawjood?.settings?.accountId;
    return id ? key + '.' + id : null;
}

export function readLayout(key) {
    const scoped = scopedKey(key);
    if (!scoped) return null;
    const current = localStorage.getItem(scoped);
    if (current !== null) return JSON.parse(current);
    const legacy = localStorage.getItem(key);
    if (legacy === null) return null;
    const layout = JSON.parse(legacy);
    try {
        localStorage.setItem(scoped, legacy);
        localStorage.removeItem(key);
    } catch { /* Keep the original when storage is full. */ }
    return layout;
}

export function writeLayout(key, layout) {
    try {
        const scoped = scopedKey(key);
        if (scoped) localStorage.setItem(scoped, JSON.stringify(layout));
    } catch { /* Device storage is optional. */ }
}
