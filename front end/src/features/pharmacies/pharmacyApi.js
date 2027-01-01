import { request } from '../../services/laravel.js';
import { listOwnedPharmacies, getOwnedPharmacy, registerPharmacy, updateOwnedPharmacy } from '../../services/pharmacies.js';

const owned = '/pharmacy-operations/pharmacies';
const reviews = id => `${owned}/${id}/review-requests`;

export async function directory(signal) {
    let page = 1;
    const items = [];
    while (true) {
        const result = await listOwnedPharmacies({ page, per_page: 100 }, signal);
        items.push(...result.data);
        if (page >= (result.meta?.last_page || 1)) return items;
        page += 1;
    }
}

export async function pharmacyDetails(id, signal) {
    const [site, insurers, registration, changes, suggestions] = await Promise.all([
        getOwnedPharmacy(id, signal),
        request(`${owned}/${id}/insurance`, { signal }),
        request(reviews(id), { signal, query: { type: 'pharmacy_registration', per_page: 1 } }),
        request(reviews(id), { signal, query: { type: 'pharmacy_update', per_page: 1 } }),
        request(reviews(id), { signal, query: { type: 'insurance_company', per_page: 100 } }),
    ]);
    return { site: { ...site.data, insurer_ids: insurers.data }, review: changes.data[0] || registration.data[0], suggestions: suggestions.data };
}

export const insuranceCompanies = async signal => {
    const { readInsurers } = await import('../../state/publicApi');
    return readInsurers(signal);
};

export function encodePharmacyPayload(fields, files, methodOverride) {
    if (!Object.values(files).some(Boolean)) return fields;
    const data = new FormData();
    if (methodOverride) data.append('_method', methodOverride);
    for (const [key, value] of Object.entries(fields)) {
        data.append(key, Array.isArray(value) ? JSON.stringify(value) : value === null ? '' : value === true ? '1' : value);
    }
    for (const [key, file] of Object.entries(files)) if (file) data.append(key + '_photo', file);
    return data;
}

export async function savePharmacy(site, review, payload, files) {
    const revise = review?.can_resubmit;
    const data = encodePharmacyPayload(payload, files, site && !revise ? 'PATCH' : null);
    if (!site) return (await registerPharmacy(data)).data.id;
    if (revise) await request(`${reviews(site.id)}/${review.id}/resubmit`, { method: 'POST', body: data });
    else if (data instanceof FormData) await request(`${owned}/${site.id}`, { method: 'POST', body: data });
    else await updateOwnedPharmacy(site.id, data);
    return site.id;
}

export function suggestInsurer(id, name, reviewId) {
    return reviewId
        ? request(`${reviews(id)}/${reviewId}/resubmit`, { method: 'POST', body: { name } })
        : request('/pharmacy-operations/insurance-company-suggestions', { method: 'POST', body: { name, pharmacy_id: id } });
}
