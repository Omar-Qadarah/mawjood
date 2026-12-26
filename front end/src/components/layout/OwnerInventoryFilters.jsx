import ManagementFilters from '../fields/ManagementFilters';
import { inventoryStatuses } from '../../data/ownerInventoryData.js';

export default function OwnerInventoryFilters({ openStockEditor, t, stockFilters, changeStockFilters, blankStockFilters, language,
    pharmacyOptions, activePharmacy }) {
    return <>
        <button type="button" className="owner-today-primary owner-stock-add" onClick={() => openStockEditor('create')}
            aria-label={t('إضافة دواء للمخزون', 'Add medicine to inventory')} title={t('إضافة دواء للمخزون', 'Add medicine to inventory')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 12h14m-7-7v14" /></svg>
        </button>
        {(stockFilters.pharmacy || stockFilters.status) && <button type="button" className="stock-clear-inline" onClick={() => changeStockFilters(blankStockFilters)}>{t('إزالة عوامل التصفية', 'Clear filters')}</button>}
        <ManagementFilters owner language={language} className="owner-reservation-filters owner-stock-filters"
            count={[stockFilters.pharmacy, stockFilters.status].filter(Boolean).length} onClear={() => changeStockFilters(blankStockFilters)}>
            <label><span>{t('الصيدلية', 'Pharmacy')}</span><select value={stockFilters.pharmacy} onChange={event => changeStockFilters({ pharmacy: event.target.value })}>
                <option value="">{t('كل الصيدليات', 'All pharmacies')}</option>
                {pharmacyOptions.filter(pharmacy => !activePharmacy || String(pharmacy.id) === activePharmacy)
                    .map(pharmacy => <option key={pharmacy.id} value={pharmacy.id}>{pharmacy.name[language]}</option>)}
            </select></label>
            <label><span>{t('حالة المخزون', 'Stock status')}</span><select value={stockFilters.status} onChange={event => changeStockFilters({ status: event.target.value })}>
                <option value="">{t('كل الحالات', 'All statuses')}</option>
                {Object.entries(inventoryStatuses).map(([id, label]) => <option key={id} value={id}>{label[language]}</option>)}
            </select></label>
        </ManagementFilters>
    </>;
}
