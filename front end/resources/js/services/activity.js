import { request } from './laravel';

export const listActivity = (query, signal) => request('/admin/activity-log', { query, signal });
