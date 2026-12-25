import { request } from './laravel';

export const getOwnerOverview = (query, signal) => request('/pharmacy-operations/overview', { query, signal });
