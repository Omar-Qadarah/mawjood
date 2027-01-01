// Fetch immutable build files only. Laravel still checks the session on navigation.
export function listenForIntent(resolve) {
    const hints = window.mawjood.settings.navigationAssets;
    if (!hints?.files) return;
    const seen = new Set();
    let pending, timer, spentAt;

    function cancel() {
        clearTimeout(timer);
        pending = null;
    }

    function blocked() {
        const connection = navigator.connection;
        return document.hidden || !navigator.onLine || connection?.saveData
            || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType);
    }

    function warm(index) {
        const file = hints.files[index];
        if (seen.has(file)) return;
        const url = new URL(file, hints.base);
        if (url.origin !== location.origin || performance.getEntriesByName(url.href).length) return;
        const hint = document.createElement('link');
        hint.rel = file.endsWith('.css') ? 'preload' : 'modulepreload';
        if (hint.rel === 'preload') hint.as = 'style';
        hint.crossOrigin = 'anonymous';
        hint.fetchPriority = 'low';
        hint.href = url.href;
        hint.addEventListener('error', () => hint.remove(), { once: true });
        document.head.append(hint);
        seen.add(file);
        spentAt = location.href;
    }

    function enter(event) {
        if (event.pointerType !== 'mouse' || blocked() || spentAt === location.href) return;
        const link = event.target.closest('a[href]');
        if (!link || pending === link || link.pathname === location.pathname || link.relList.contains('external')) return;
        const id = resolve(link);
        const indexes = hints.routes[id];
        if (!indexes?.length) return;
        cancel();
        pending = link;
        const from = location.href;
        function run(start, end) {
            if (blocked() || location.href !== from || !link.matches(':hover') || resolve(link) !== id) return cancel();
            indexes.slice(start, end).forEach(warm);
            if (!start && indexes.length > end) timer = setTimeout(() => run(end, 16), 150);
            else cancel();
        }
        timer = setTimeout(() => run(0, 4), 200);
    }

    function leave(event) {
        if (pending && !pending.contains(event.relatedTarget)) cancel();
    }

    function prepareSearch(event) {
        if (location.pathname !== '/' || blocked() || !event.target.matches('.reference-hero-search input[name=search]')
            || event.target.value.trim().length < 2) return;
        hints.routes['/search']?.slice(0, 10).forEach(warm);
        if (!window.mawjood.settings.accountId) void import('../customer/startMedicineSearch.js').catch(() => {});
    }

    function press(event) {
        cancel();
        if (event.pointerType !== 'touch' || blocked()) return;
        const link = event.target.closest('a[href]');
        if (resolve(link) !== '/pharmacies/:pharmacy') return;
        hints.routes['/pharmacies/:pharmacy']?.slice(0, 4).forEach(warm);
    }

    document.addEventListener('input', prepareSearch);
    document.addEventListener('pointerover', enter);
    document.addEventListener('pointerout', leave);
    document.addEventListener('pointerdown', press, true);
    return () => {
        cancel();
        document.removeEventListener('input', prepareSearch);
        document.removeEventListener('pointerover', enter);
        document.removeEventListener('pointerout', leave);
        document.removeEventListener('pointerdown', press, true);
    };
}
