import { request } from './laravel';

const profile = owner => owner ? '/pharmacy-operations/profile' : '/admin/profile';

export const updateProfile = (owner, body) => request(profile(owner), { method: 'POST', body });
export const updatePassword = (owner, body) => request(profile(owner) + '/password', { method: 'PATCH', body });
