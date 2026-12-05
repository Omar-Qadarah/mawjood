import { request } from './laravel';

export function readPrescription(image, provider, consent) {
    const body = new FormData();
    body.append('image', image);
    body.append('provider', provider);
    body.append('consent', consent ? '1' : '0');
    if (provider === 'gemini') body.append('gemini_consent', consent ? '1' : '0');
    return request('/prescriptions/read', { method: 'POST', body });
}

export function uploadPickupDocuments(form) {
    const body = new FormData();
    body.append('image', form.get('image'));
    body.append('picker_id', form.get('picker_id'));
    return request('/prescriptions', { method: 'POST', body });
}

export const searchPrescriptionPharmacies = (body, signal) => request('/prescriptions/pharmacies', { method: 'POST', body, signal });
