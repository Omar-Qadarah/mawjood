import { request } from '../../../resources/js/services/laravel.js';
import { useAdminResource } from '../../api/useAdminResource.js';

export function useAdminPharmacies(path, query, revision) {
    return useAdminResource(path === null ? null : '/admin/pharmacies' + path, query, revision);
}

export function approveLegacyPharmacy(id) {
    return request('/admin/pharmacies/' + id + '/approve', { method: 'POST' });
}

export function pharmacyDisplayStatus(pharmacy) {
    return pharmacy?.status === 'pending' && pharmacy.registration_review?.status === 'rejected' ? 'rejected' : pharmacy?.status;
}