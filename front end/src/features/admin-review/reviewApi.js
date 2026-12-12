import { request } from '../../../resources/js/services/laravel.js';

const base = '/admin/review-requests';

export function loadReviews(query, signal) {
    return request(base, { query, signal });
}

export async function loadReview(id, signal) {
    return (await request(base + '/' + id, { signal })).data;
}

export async function decideReview(id, decision, reason) {
    const body = decision === 'reject' ? { reason } : undefined;
    return (await request(base + '/' + id + '/' + decision, { method: 'POST', body })).data;
}
