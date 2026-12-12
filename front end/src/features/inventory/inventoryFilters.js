import { inventoryCatalog, stockFacts } from '../../data/ownerInventoryData.js';
import { normalizeTableText as normalize } from '../../components/table/tableValues.js';

export const medicineFor = item => item.medicine || inventoryCatalog[item.medicineId];

export const stockQuery = (item, query) => {
    if (!query) return true;
    const reference = query.replace(/^#/, '');
    const medicine = medicineFor(item);
    return (reference && String(item.id).includes(reference))
        || Boolean(medicine && [medicine.name, medicine.ingredient, medicine.pack].some(field =>
            Object.values(field).some(value => normalize(value).includes(query))));
};

export const matchesStockFilters = (item, filters) => (!filters.pharmacy || String(item.pharmacyId) === filters.pharmacy) &&
    (!filters.status || stockFacts(item).status === filters.status);
