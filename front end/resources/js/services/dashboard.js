import { request } from './laravel';

export const getAdminOverview = () => request('/admin/dashboard/summary');
export const getOwnerOverview = (query, signal) => request('/pharmacy-operations/overview', { query, signal });
export const getOwnerAttention = signal => request('/pharmacy-operations/attention', { signal });
