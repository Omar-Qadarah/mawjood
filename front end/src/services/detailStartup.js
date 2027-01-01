// Keep a single read tied to its navigation. Retries and later visits always read again.
export function startDetail(read, matches, navigationSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    navigationSignal.addEventListener('abort', abort, { once: true });
    let pending = read(controller.signal);
    pending.catch(() => {}).finally(() => navigationSignal.removeEventListener('abort', abort));
    return (current, signal) => {
        const first = pending;
        pending = null;
        if (!first) return;
        if (signal.aborted || !matches(current)) {
            abort();
            return;
        }
        signal.addEventListener('abort', abort, { once: true });
        return first;
    };
}