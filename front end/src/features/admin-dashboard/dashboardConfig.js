import { defaultBoard, financialCards, regions as mapRegions } from '../dashboard/dashboardData.js';

export const regionIds = {
    Amman: 'JO.AM', Irbid: 'JO.IR', Zarqa: 'JO.AZ', Mafraq: 'JO.MA',
    Ajloun: 'JO.AJ', Jerash: 'JO.JA', Madaba: 'JO.MD', Balqa: 'JO.BA',
    Karak: 'JO.KA', Tafileh: 'JO.AT', Maan: 'JO.MN', Aqaba: 'JO.AQ',
};

export const governorates = Object.fromEntries(Object.entries(regionIds).map(([name, id]) => [name, mapRegions[id]]));

export const cards = {
    ...financialCards,
    grossProfit: ['إجمالي ربح الصيدليات', 'Pharmacy gross profit'],
    financial: ['مبيعات الصيدليات وأرباحها', 'Pharmacy sales and gross profit'],
    pending: ['طلبات قيد المراجعة', 'Pending review requests'],
    active: ['الصيدليات النشطة', 'Active pharmacies'],
    completed: ['الحجوزات المستلمة', 'Picked-up reservations'],
    fees: ['إيرادات رسوم الخدمة', 'Service fee revenue'],
    activity: ['الحجوزات والاستلامات', 'Reservations and pickups'],
    profits: ['رسم إيرادات رسوم الخدمة', 'Service fee revenue chart'],
    jordanMap: ['الحجوزات حسب المحافظة', 'Reservations by governorate'],
    upNext: ['طلبات تحتاج إلى مراجعة', 'Requests needing review'],
    newPharmacies: ['الصيدليات الجديدة', 'New pharmacies'],
    bookingCustomers: ['العملاء الذين حجزوا', 'Customers who booked'],
    nearDeadlines: ['الحجوزات القريبة من المهلة', 'Reservations nearing deadline'],
};

export const metrics = {
    pending: ['pending_review_requests', 'requests'],
    active: ['active_pharmacies', 'pharmacies'],
    completed: ['completed_reservations', 'reservations'],
    fees: ['service_fee_revenue'],
    newPharmacies: ['new_pharmacies', 'pharmacies'],
    bookingCustomers: ['reserving_customers', 'reservations'],
    nearDeadlines: ['upcoming_reservations', 'reservations'],
};

export const kinds = {
    bar: ['أعمدة', 'Bar'], line: ['خطي', 'Line'], area: ['مساحات', 'Area'],
    pie: ['فطيرة', 'Pie'], donut: ['دونات', 'Donut'],
};

const key = 'mawjood.admin.dashboard.v2';
const defaults = defaultBoard(cards, { financial: 'line', activity: 'bar', profits: 'bar' },
    ['salesTotal', 'grossProfit', 'fees', 'pending']);

export const adminBoard = {
    defaults, metricKeys: ['salesTotal', 'grossProfit', ...Object.keys(metrics)], chartTypes: defaults.type,
    container: '.admin-root', compactWidth: 690,
    read() {
        try {
            const saved = JSON.parse(localStorage.getItem(key));
            if (!Array.isArray(saved?.order) || !Array.isArray(saved?.hidden)) return defaults;
            return {
                order: [...new Set([...saved.order.filter(card => Object.hasOwn(cards, card)), ...defaults.order])],
                hidden: saved.hidden.filter(card => Object.hasOwn(cards, card)),
                type: Object.fromEntries(Object.entries(defaults.type).map(([card, type]) =>
                    [card, Object.hasOwn(kinds, saved.type?.[card]) ? saved.type[card] : type])),
                sizes: saved.sizes || {}, slots: saved.slots || {},
            };
        } catch { return defaults; }
    },
    save(value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage is optional. */ }
    },
    dimensions(key, compact, columns) {
        if (this.metricKeys.includes(key)) return { span: 1, height: compact ? 116 : 114, minimumHeight: 105 };
        if (key === 'upNext') return { span: columns, height: 455, minimumHeight: 230 };
        if (key === 'jordanMap' || key === 'financial') return null;
        return { span: columns, height: compact ? 300 : 365, minimumHeight: 260 };
    },
};

const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman', dateStyle: 'short' });

export function dashboardQuery(governorate, period) {
    const to = calendar.format(new Date());
    if (period === 'all') return { governorate: governorate || undefined, period, to };
    const first = new Date(to + 'T12:00:00Z');
    first.setUTCDate(first.getUTCDate() - period + 1);
    return { governorate: governorate || undefined, from: first.toISOString().slice(0, 10), to };
}

export function destinationFilters(key, scope, id) {
    const province = { governorate: scope.governorate || undefined };
    const window = { ...province, from: scope.from || undefined, to: scope.to };
    return {
        pending: { ...province, status: 'pending', id },
        active: { ...province, status: 'active' },
        completed: { ...window, status: 'completed', date_basis: 'completed' },
        newPharmacies: window,
        bookingCustomers: { ...window, view: 'bookers' },
        nearDeadlines: { ...province, deadline: 'upcoming' },
    }[key];
}
