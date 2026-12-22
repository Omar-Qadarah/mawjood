import { places } from '../places';
import { cityLabel, regionLabel } from '../features/pharmacies/pharmacyData.js';
import CustomerSearchField from './CustomerSearchField';
import CustomerSearchAddress from './CustomerSearchAddress';

export default function MedicineSearchControls({ words, arabic, input, setInput, submitSearch, submitSmartSearch, searchInput, prescriptionUrl,
    continuation = false, filters, results, updateFilters, reset, searchPin, changeSearchLocation, canSort, onPickOnMap }) {
    const t = (ar, en) => arabic ? ar : en;
    const language = t('ar', 'en');
    const cities = [...new Set([
        ...(filters.governorate ? places[filters.governorate]?.cities ?? [] : results?.cities ?? []),
        ...(filters.city ? [filters.city] : []),
    ])];
    function chooseGovernorate(event) {
        const governorate = event.target.value;
        updateFilters(governorate ? { governorate, city: '', radius: 'all' } : { governorate, city: '' });
    }
    return <>
        <div className="reference-query-form">
            <CustomerSearchField language={language} rememberSearch={!continuation} scan heroStyle scanHref={prescriptionUrl}
                id="medicine-query" inputRef={searchInput} value={input} onChange={event => setInput(event.target.value)}
                onSubmit={submitSearch} onSmartSearch={submitSmartSearch} />
            <label className="reference-search-area">{words.governorate}
                <select value={filters.governorate} onChange={chooseGovernorate}>
                    <option value="">{words.governorates}</option>
                    {Object.keys(places).map(name => <option value={name} key={name}>{regionLabel(name, language)}</option>)}
                </select>
            </label>
            <label className="reference-search-area">{words.city}
                <select value={filters.city} onChange={event => updateFilters(event.target.value ?
                    { city: event.target.value, radius: 'all' } : { city: '' })}>
                    <option value="">{words.cities}</option>
                    {cities.map(city => <option value={city} key={city}>{cityLabel(city, language)}</option>)}
                </select>
            </label>
        </div>
        <div className="reference-explore-options">
            <CustomerSearchAddress compact onPickOnMap={onPickOnMap} searchPin={searchPin} location={results?.meta.location}
                onPinChange={pin => changeSearchLocation(pin ? 'temporary' : 'clear', pin)}
                onUseSaved={() => changeSearchLocation('saved')} />
            <label className="reference-search-check"><input type="checkbox" checked={filters.inStock}
                onChange={event => updateFilters({ inStock: event.target.checked })} />{continuation ? t('الطلب كاملًا فقط', 'Full order only') : words.stock}</label>
            <label className="reference-search-check"><input type="checkbox" checked={filters.open}
                onChange={event => updateFilters({ open: event.target.checked })} />{words.open}</label>
            {canSort && <label className="reference-search-sort">{t('الترتيب', 'Sort')}
                <select value={filters.sort} onChange={event => updateFilters({ sort: event.target.value })}>
                    <option value="recommended">{t('حسب التوفر', 'Availability')}</option>
                    <option value="price">{t('الأقل سعرًا', 'Lowest price')}</option>
                    <option value="rating">{t('الأعلى تقييمًا', 'Highest rated')}</option>
                    {results?.meta.location?.source && <option value="distance">{t('الأقرب', 'Nearest')}</option>}
                </select>
            </label>}
            <button type="button" className="reference-search-reset" onClick={reset}>{t('مسح الفلاتر', 'Clear filters')}</button>
        </div>
    </>;
}

