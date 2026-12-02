import { request } from './laravel';

export const listDirectoryRecords = (entity, query, signal) => request('/admin/' + entity, { query, signal });
export const getDirectoryRecord = (entity, id) => request('/admin/' + entity + '/' + id);

export function saveDirectoryRecord(entity, id, body) {
    const path = '/admin/' + entity + (id ? '/' + id : '');
    return request(path, { method: id ? 'PATCH' : 'POST', body });
}

export function removeDirectoryRecord(entity, id) {
    const path = '/admin/' + entity + '/' + id;
    return entity === 'pharmacies' ? request(path, { method: 'DELETE' }) : request(path + '/anonymize', { method: 'POST' });
}
