const key = 'mawjood.search.pin.v1.' + (window.mawjood.settings.accountId ?? 'guest');

export function lastPin() {
    try {
        const { latitude, longitude } = JSON.parse(localStorage.getItem(key) || '{}');
        if (Number.isFinite(latitude) && latitude >= 29 && latitude <= 33.5 &&
            Number.isFinite(longitude) && longitude >= 34.9 && longitude <= 39.4) return { latitude, longitude };
    } catch { /* Browser storage may be unavailable. */ }
    return null;
}

export function rememberPin(pin) {
    try {
        if (pin) localStorage.setItem(key, JSON.stringify({ latitude: pin.latitude, longitude: pin.longitude }));
        else localStorage.removeItem(key);
    } catch { /* Keep the current search usable without storage. */ }
}
