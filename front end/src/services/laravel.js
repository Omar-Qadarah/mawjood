import client from './api';

export const laravelSettings = window.mawjood.settings;

const pending = new Map();
const publicReads = /^\/(?:insurance-companies|medicines\/(?:catalog(?:\/\d+)?|search)|pharmacies\/\d+\/medicines)$/;

export async function request(path, options = {}) {
    const { method = 'GET', query, signal, body } = options;
    if (method !== 'GET') pending.clear();
    if (method !== 'GET' || body !== undefined || !publicReads.test(path)) return send(path, options);

    signal?.throwIfAborted();
    const key = client.getUri({ url: laravelSettings.apiBase + path, params: query });
    let entry = pending.get(key);
    if (!entry) {
        const controller = new AbortController();
        entry = { controller, readers: 0 };
        pending.set(key, entry);
        entry.response = send(path, { query, signal: controller.signal }).finally(() => {
            if (pending.get(key) === entry) pending.delete(key);
        });
    }

    // Each view can cancel its own read without cancelling another view's request.
    entry.readers++;
    let cancel;
    try {
        if (!signal) return await entry.response;
        const aborted = new Promise((_, reject) => {
            cancel = () => reject(signal.reason);
            signal.addEventListener('abort', cancel, { once: true });
        });
        return await Promise.race([entry.response, aborted]);
    } finally {
        if (cancel) signal.removeEventListener('abort', cancel);
        if (--entry.readers === 0 && pending.get(key) === entry) {
            pending.delete(key);
            entry.controller.abort();
        }
    }
}

async function send(path, { method = 'GET', body, signal, query } = {}) {
    try {
        const response = await client.request({ url: laravelSettings.apiBase + path, method, data: body, signal, params: query });
        return response.status === 204 ? null : response.data;
    } catch (exception) {
        if (!exception.response) throw exception;

        const { data: result } = exception.response;
        const errors = Object.values(result?.errors ?? {}).flat();
        const error = new Error(exception.recoveryMessage || errors.join('\n') || result?.message || 'The request could not be completed.');
        error.code = result?.code;
        if (error.code === 'duplicate_reservation') error.reservationId = result.reservation_id;
        error.status = exception.response.status;
        error.validationErrors = result?.errors;
        throw error;
    }
}
