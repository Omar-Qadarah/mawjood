// Only retry asset failures that reached a page error boundary. Keep HTTP and render errors visible.
const failedAssets = new WeakSet();
window.addEventListener('vite:preloadError', ({ payload }) => {
    if (payload instanceof Error && /dynamically imported module|importing a module|unable to preload css|module script failed/i.test(payload.message)) {
        failedAssets.add(payload);
    }
});

export function retryMissingAsset(error) {
    if (!failedAssets.has(error) || !navigator.onLine) return false;
    const key = 'mawjood.lastAssetRetry';
    const now = Date.now();
    try {
        if (now - Number(sessionStorage.getItem(key)) < 30000) return false;
        sessionStorage.setItem(key, String(now));
    } catch {
        return false;
    }
    window.location.reload();
    return true;
}
