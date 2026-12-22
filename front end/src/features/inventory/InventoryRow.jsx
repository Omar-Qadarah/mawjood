import { inventoryStatuses, stockFacts } from '../../data/ownerInventoryData.js';
import { medicineFor } from './inventoryFilters.js';

export default function InventoryRow({ item, selected, photo, language, digits, t, pharmacyName, select, openStockEditor }) {
    const medicine = medicineFor(item);
    const { available, status } = stockFacts(item);
    return <div className="owner-stock-row-shell">
        <button type="button" className="owner-today-row" data-record={item.id} data-stock-id={item.id} aria-pressed={item.id === selected} onClick={() => select(item.id)}>
            <span className="owner-stock-row-name"><strong>{medicine.name[language]}</strong><small>{medicine.pack[language]}</small>
                {status !== 'available' && <span className="portal-notice" data-stock-state={status}
                    data-tone={status === 'out' ? 'danger' : status === 'low' ? 'warning' : 'muted'}>
                    {inventoryStatuses[status][language]}
                </span>}
            </span>
            <span className="owner-reservation-cell">{pharmacyName(item.pharmacyId)}</span>
            <strong className="owner-reservation-cell owner-stock-quantity">{digits(available)}</strong>
        </button>
        {photo ? <button className="owner-stock-thumb" type="button" aria-haspopup="dialog"
            aria-label={t('كبّر صورة ', 'Enlarge photo of ') + medicine.name[language]} onClick={() => openStockEditor('view', item)}><img src={photo} alt="" /></button>
            : <span className="owner-stock-thumb" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-4-4a2 2 0 0 0-3 0L5 20" /></svg></span>}
    </div>;
}
