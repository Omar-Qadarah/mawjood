import { request } from './laravel';

export function readPrescription(image, consent) {
    const body = new FormData();
    body.append('image', image);
    body.append('consent', consent ? '1' : '0');
    return request('/prescriptions/read', { method: 'POST', body });
}

export const searchPrescriptionMatches = body => request('/prescriptions/matches', { method: 'POST', body });
