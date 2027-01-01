import { request } from '../../services/laravel.js';

const base = '/admin/review-requests';

export function loadReviews(query, signal) {
    return request(base, { query, signal });
}

export async function loadReview(id, signal) {
    return (await request(base + '/' + id, { signal })).data;
}

// Historical reviews may include inactive insurers, which the public list excludes.
export async function loadReviewInsurers(ids, signal) {
    const missing = new Set(ids);
    const companies = [];
    for (let page = 1; missing.size; page++) {
        const result = await request('/admin/insurance-companies', { query: { page, per_page: 100 }, signal });
        for (const item of result.data) {
            if (missing.delete(item.id)) companies.push(item);
        }
        if (page >= result.last_page || !result.data.length) break;
    }
    return companies;
}

export async function decideReview(id, decision, reason) {
    const body = decision === 'reject' ? { reason } : undefined;
    return (await request(base + '/' + id + '/' + decision, { method: 'POST', body })).data;
}
