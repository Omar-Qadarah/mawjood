import ManagementFilters from '../fields/ManagementFilters';
import PaymentFilter from '../../features/reservations/PaymentFilter.jsx';
import { reservationStatuses } from '../../data/ownerReservationData.js';

export default function OwnerReservationFilters({ language, filters, changeFilters, t, pharmacyOptions, activePharmacy, regionOptions }) {
    return <ManagementFilters owner language={language} className="owner-reservation-filters"
        count={[filters.pharmacy, filters.region, filters.payment, filters.status].filter(Boolean).length} onClear={() => changeFilters({ pharmacy: '', region: '', payment: '', status: '' })}>
        <label><span>{t('الصيدلية', 'Pharmacy')}</span><select value={filters.pharmacy} onChange={event => changeFilters({ pharmacy: event.target.value })}>
            <option value="">{t('كل الصيدليات', 'All pharmacies')}</option>
            {pharmacyOptions.filter(pharmacy => (!filters.region || pharmacy.region === filters.region) &&
                (!activePharmacy || String(pharmacy.id) === activePharmacy)).map(pharmacy =>
                <option key={pharmacy.id} value={pharmacy.id}>{pharmacy.name[language]}</option>)}
        </select></label>
        <label><span>{t('المحافظة', 'Governorate')}</span><select value={filters.region} onChange={event => changeFilters({ region: event.target.value })}>
            <option value="">{t('كل المحافظات', 'All governorates')}</option>
            {Object.entries(regionOptions).map(([id, name]) => <option key={id} value={id}>{name[language]}</option>)}
        </select></label>
        <label><span>{t('الدفع', 'Payment')}</span><PaymentFilter language={language} value={filters.payment} onChange={changeFilters} /></label>
        <label><span>{t('الحالة', 'Status')}</span><select value={filters.status} onChange={event => changeFilters({ status: event.target.value })}>
            <option value="">{t('كل الحالات', 'All statuses')}</option>
            {Object.entries(reservationStatuses).filter(([id]) => id !== 'pickupExpired').map(([id, name]) =>
                <option key={id} value={id}>{name[language]}</option>)}
        </select></label>
    </ManagementFilters>;
}
