export const regions = {
    'JO.AM': ['عمّان', 'Amman'], 'JO.IR': ['إربد', 'Irbid'], 'JO.AQ': ['العقبة', 'Aqaba'],
    'JO.AZ': ['الزرقاء', 'Zarqa'], 'JO.MA': ['المفرق', 'Mafraq'], 'JO.AJ': ['عجلون', 'Ajloun'],
    'JO.JA': ['جرش', 'Jerash'], 'JO.BA': ['البلقاء', 'Balqa'], 'JO.MD': ['مادبا', 'Madaba'],
    'JO.KA': ['الكرك', 'Karak'], 'JO.MN': ['معان', 'Ma’an'], 'JO.AT': ['الطفيلة', 'Tafilah'],
};

export function regionKey(name) {
    if (!name || regions[name]) return name;
    if (name === 'Maan') return 'JO.MN';
    if (name === 'Tafileh') return 'JO.AT';
    return Object.keys(regions).find(key => regions[key].includes(name));
}

export const financialCards = {
    salesTotal: ['إجمالي المبيعات', 'Total sales'],
    grossProfit: ['الربح الإجمالي', 'Gross profit'],
    financial: ['المبيعات والأرباح', 'Sales and gross profit'],
};

export const cards = {
    ...financialCards,
    pending: ['تتطلب ردًا', 'Needs response'], pickups: ['استلامات اليوم', 'Today’s pickups'],
    pickedUp: ['تم الاستلام', 'Picked up'], stock: ['مشاكل المخزون', 'Stock issues'],
    activity: ['الحجوزات والاستلامات', 'Reservations and pickups'],
    jordanMap: ['الحجوزات حسب المحافظة', 'Reservations by governorate'], upNext: ['الحجوزات القادمة', 'Upcoming reservations'],
    sales: ['المبيعات', 'Sales'], pharmacyCount: ['عدد الصيدليات', 'Pharmacy count'],
    profits: ['رسم الربح الإجمالي', 'Gross profit chart'], bookingCount: ['عدد الحجوزات', 'Reservation count'],
    pickupCount: ['عدد الاستلامات', 'Pickup count'], stockIssues: ['حجوزات بمشاكل مخزون', 'Reservations with stock issues'],
};

export const metricKeys = ['salesTotal', 'grossProfit', 'pending', 'pickups', 'pickedUp', 'stock'];
export const chartTypes = { financial: 'line', activity: 'line', sales: 'bar', pharmacyCount: 'pie', profits: 'area', bookingCount: 'bar', pickupCount: 'line', stockIssues: 'bar' };
export const kinds = { line: ['خطي', 'Line'], bar: ['أعمدة', 'Bar'], area: ['مساحات', 'Area'], pie: ['دائري', 'Pie'] };
export function defaultBoard(catalog, types, primaryMetrics) {
    const visible = [...primaryMetrics, 'jordanMap', 'financial', 'upNext'];
    const hidden = Object.keys(catalog).filter(key => !visible.includes(key));
    return { order: [...visible, ...hidden], hidden, type: types, sizes: {}, slots: {} };
}

export const defaults = defaultBoard(cards, chartTypes, ['salesTotal', 'grossProfit', 'pending', 'pickups']);
const storageKey = 'mawjood.owner.dashboard.v2';

export function readDashboard() {
    try {
        const saved = JSON.parse(localStorage.getItem(storageKey));
        if (!saved || !Array.isArray(saved.order) || !Array.isArray(saved.hidden)) return defaults;
        return {
            ...defaults,
            order: [...new Set([...saved.order.filter(key => Object.hasOwn(cards, key)), ...defaults.order])],
            hidden: saved.hidden.filter(key => Object.hasOwn(cards, key)),
            type: Object.fromEntries(Object.entries(chartTypes).map(([key, type]) => [key, Object.hasOwn(kinds, saved.type?.[key]) ? saved.type[key] : type])),
            sizes: saved.sizes || {},
            slots: saved.slots || {},
        };
    } catch { return defaults; }
}

export function saveDashboard(layout) {
    try { localStorage.setItem(storageKey, JSON.stringify(layout)); } catch { /* Device storage is optional. */ }
}

const bucketKeys = ['bookings', 'pickups', 'stock', 'excluded'];
// Add in fils so the chart and period cards agree across pharmacies.
const fils = value => Math.round(Number(value) * 1000);

export function financialSummary(series) {
    let sales = 0, profit = 0, pickups = 0, excluded = 0;
    const points = series.map(row => {
        const missing = Number(row.excluded ?? (row.profits == null ? row.pickups : 0));
        const known = row.pickups > 0 && missing === row.pickups ? null : row.profits;
        sales += fils(row.sales ?? 0);
        profit += fils(known ?? 0);
        pickups += row.pickups;
        excluded += missing;
        return { ...row, profits: known };
    });
    return { pickups, salesTotal: sales / 1000, grossProfit: pickups && excluded === pickups ? null : profit / 1000, excluded, points };
}

export function dashboardTotals(rows) {
    const byDate = new Map();
    const counts = { pending: 0, pickups: 0, pickedUp: 0, stock: 0, bookings: 0 };
    for (const { dashboard } of rows) {
        for (const key in counts) counts[key] += dashboard.counts[key];
        for (const bucket of dashboard.series) {
            if (!byDate.has(bucket.date)) byDate.set(bucket.date, {});
            const totals = byDate.get(bucket.date);
            totals.sales = (fils(totals.sales ?? 0) + fils(bucket.sales ?? 0)) / 1000;
            if (bucket.profits != null) totals.profits = (fils(totals.profits ?? 0) + fils(bucket.profits)) / 1000;
            for (const key of bucketKeys) {
                if (bucket[key] != null) totals[key] = (totals[key] || 0) + Number(bucket[key]);
            }
        }
    }
    const series = [...byDate.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([date, values]) => ({ date, ...values }));
    const queue = rows.flatMap(row => row.dashboard.queue).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5);
    return { counts, series, queue };
}

// Weekly buckets start on Sunday in Jordan. Keep the first partial week inside the selected dates.
export function groupDashboardRows(rows, group) {
    if (!['week', 'month'].includes(group)) return rows;
    const buckets = new Map();
    for (const row of rows) {
        const day = new Date(row.date + 'T00:00:00Z');
        day.setUTCDate(group === 'month' ? 1 : day.getUTCDate() - day.getUTCDay());
        const key = day.toISOString().slice(0, 10);
        if (!buckets.has(key)) buckets.set(key, { date: group === 'month' ? key : row.date });
        const bucket = buckets.get(key);
        for (const [name, value] of Object.entries(row)) {
            if (name === 'date' || value == null) continue;
            const previous = bucket[name] ?? 0;
            bucket[name] = ['sales', 'profits', 'revenue'].includes(name)
                ? (fils(previous) + fils(value)) / 1000 : previous + Number(value);
        }
        if (row.profits === null && bucket.profits === undefined) bucket.profits = null;
    }
    return [...buckets.values()];
}
