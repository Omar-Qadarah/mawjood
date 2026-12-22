import client from './api';

export const laravelSettings = window.mawjood.settings;

export async function request(path, { method = 'GET', body, signal, query } = {}) {
    try {
        const response = await client.request({ url: laravelSettings.apiBase + path, method, data: body, signal, params: query });
        return response.status === 204 ? null : response.data;
    } catch (exception) {
        if (!exception.response) throw exception;

        const { data: result } = exception.response;
        const errors = Object.values(result?.errors ?? {}).flat();
        const error = new Error(errors.join('\n') || result?.message || 'The request could not be completed.');
        error.code = result?.code;
        if (error.code === 'duplicate_reservation') error.reservationId = result.reservation_id;
        error.status = exception.response.status;
        error.validationErrors = result?.errors;
        throw error;
    }
}
