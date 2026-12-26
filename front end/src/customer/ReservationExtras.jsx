import PageControls from '../components/PageControls';
import MedicineSearchInput from './MedicineSearchInput';
import { draftsCopy, displayPrice, language } from './reservationLocale';

export default function ReservationExtras({ cardSelection, review, tr, findMedicine, busy, startingSearch, results, cart, updateCart,
    localSearchPage }) {
    return <section className="panel reservation-panel reservation-booking-card reservation-add-medicine">
        <h2>{tr('ابحث عن دواء آخر في هذه الصيدلية', 'Find another medicine at this pharmacy')}</h2>
        <form className="reservation-search" onSubmit={(event) => {
            event.preventDefault();
            const search = new FormData(event.currentTarget).get('search').trim();
            if (search) findMedicine(search);
        }}>
            <div className="smart-medicine-stacked">
                <label htmlFor="reservation-search-medicine">{tr('اسم الدواء', 'Medicine name')}</label>
                <MedicineSearchInput language={language} inline smartDisabled={busy}
                    id="reservation-search-medicine" name="search" defaultValue={startingSearch} maxLength={cardSelection ? 100 : 150} required
                    onResult={term => {
                        const input = document.getElementById('reservation-search-medicine');
                        input.value = term;
                        input.form.requestSubmit();
                    }} />
            </div>
            <button className="button primary" disabled={busy || review !== null}>{tr('بحث', 'Search')}</button>
        </form>
        {results?.length === 0 && <p>{tr('لا توجد عبوات متوفرة.', 'No available packages found.')}</p>}
        <ul className="reservation-lines">{results?.map(listing => <li key={listing.id}>
            <span><strong>{tr(listing.medicine.name_ar || listing.medicine.name_en, listing.medicine.name_en)}</strong> · {tr(listing.pharmacy.name_ar || listing.pharmacy.name_en, listing.pharmacy.name_en)}
                <small className="table-secondary"><bdi>{listing.currency} {displayPrice(listing.selling_price)}</bdi> {draftsCopy.each}</small></span>
            <button className="button secondary" disabled={busy || review !== null || cart.some(line => line.listing.id === listing.id)
                || (cart.length > 0 && cart[0].listing.pharmacy.id !== listing.pharmacy.id)}
                onClick={() => updateCart([...cart, { listing, quantity: 1 }])}>{tr('إضافة', 'Add')}</button>
        </li>)}</ul>
        {localSearchPage?.last > 1 && <PageControls className="customer-list-pagination" label={tr('صفحات الأدوية', 'Medicine search pages')} buttonClass="button secondary"
            current={localSearchPage.current} last={localSearchPage.last} busy={busy} onPage={target => findMedicine(localSearchPage.search, target)}
            previous={tr('السابق', 'Previous')} next={tr('التالي', 'Next')}>
            <span>{tr('صفحة', 'Page')} {localSearchPage.current} {tr('من', 'of')} {localSearchPage.last}</span>
        </PageControls>}
    </section>;
}
