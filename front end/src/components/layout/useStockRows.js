import { useMemo } from 'react';
import { medicineFor, matchesStockFilters, stockQuery } from '../../features/inventory/inventoryFilters.js';
import { stockFacts } from '../../data/ownerInventoryData.js';

export default function useStockRows({ inventory, movements, live, records, stock, inActivePharmacy, activePharmacy,
    pharmacyOptions, language, paged, stockFilters, query }) {
    const scopedStock = useMemo(() => inventory || movements
        ? live ? records.data || [] : stock.items.filter(inActivePharmacy) : [],
    [inventory, movements, live, records.data, stock.items, activePharmacy]);
    const names = useMemo(() => new Map(pharmacyOptions.map(site => [String(site.id), site.name[language]])), [pharmacyOptions, language]);
    const pharmacyName = id => names.get(String(id)) || '';
    const visibleStock = useMemo(() => paged ? scopedStock : inventory
        ? scopedStock.filter(item => matchesStockFilters(item, stockFilters) && stockQuery(item, query)) : [],
    [paged, inventory, scopedStock, stockFilters, query]);
    const stockSort = {
        medicine: item => medicineFor(item).name[language] + ' ' + medicineFor(item).pack[language],
        pharmacy: item => pharmacyName(item.pharmacyId),
        available: item => stockFacts(item).available,
    };

    return { visibleStock, stockSort, names, scopedStock, pharmacyName };
}
