import { request } from './laravel';

export const getOwnerOverview = (query, signal) => request('/pharmacy-operations/overview', { query, signal });

export const getAdminSummary = (query, signal) => request('/admin/dashboard/summary', { query, signal });
export const defaultPeriod = '7';

export function dashboardQuery(governorate, period) {
    const to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman', dateStyle: 'short' }).format(new Date());
    if (period === 'all') return { governorate: governorate || undefined, period, to };
    const first = new Date(to + 'T12:00:00Z');
    first.setUTCDate(first.getUTCDate() - period + 1);
    return { governorate: governorate || undefined, from: first.toISOString().slice(0, 10), to };
}
