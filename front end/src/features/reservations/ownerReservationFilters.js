import { normalizeTableText as normalize } from '../../components/table/tableValues.js';

export const totalPacks = item => item.medicines.reduce((count, medicine) => count + medicine.wanted, 0);
export const stockIssue = item => item.stockBlocked || item.medicines.some(medicine => medicine.wanted > medicine.held);

export function matchesReservationQuery(item, query) {
    if (!query) return true;
    const reference = query.replace(/^#/, '');
    return (reference && (String(item.id).includes(reference) || normalize(item.code).includes(reference)))
        || item.medicines.some(medicine => Object.values(medicine.name).some(name => normalize(name).includes(query)));
}

export const matchesFilters = (item, values) => (!values.pharmacy || values.pharmacy === String(item.pharmacyId)) &&
    (!values.region || values.region === item.region) && (!values.status || values.status === item.state) &&
    (!values.from || values.from <= item.dateKey) && (!values.to || values.to >= item.dateKey);
