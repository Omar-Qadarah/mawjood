import { useRef } from 'react';
import useMobileLayout from './useMobileLayout';
import { dismiss } from './useDrawerSwipe';
import FilterDrawer from './FilterDrawer';
import CustomerIcon from './CustomerIcon';
import { places } from '../places';
import { cityLabel, regionLabel } from '../features/pharmacies/pharmacyData.js';
import CustomerSearchField from './CustomerSearchField';
import CustomerSearchAddress from './CustomerSearchAddress';

export default function MedicineSearchControls({ words, arabic, input, setInput, submitSearch, submitSmartSearch, searchInput, prescriptionUrl,
    continuation = false, filters, results, updateFilters, reset, searchPin, changeSearchLocation, canSort, onPickOnMap, compareEnabled, comparing, setComparing }) {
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
    const mobile = useMobileLayout();
    const drawer = useRef(null);
    const title = t('الفلاتر', 'Filters');
    const active = Boolean(filters.governorate || filters.city || filters.inStock || filters.open || searchPin || (canSort && filters.sort && filters.sort !== 'recommended'));
    const canCompare = mobile && compareEnabled;
    const hasLocation = Boolean(searchPin || results?.meta.location?.source);
    function changeSort(event) {
        const sort = event.target.value;
        if (sort === 'distance' && !hasLocation) {
            drawer.current?.close();
            onPickOnMap?.();
            return;
        }
        setComparing(sort === 'compare');
        if (sort === 'compare') {
            if (filters.sort !== 'price' || !filters.inStock) updateFilters({ sort: 'price', inStock: true });
            dismiss(drawer.current);
        } else if (filters.sort !== sort) updateFilters({ sort });
    }
    const areas = <>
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
    </>;
    const options = (
        <div className="reference-explore-options">
            <CustomerSearchAddress compact onPickOnMap={onPickOnMap && (() => { drawer.current?.close(); onPickOnMap(); })} searchPin={searchPin} location={results?.meta.location}
                onPinChange={pin => changeSearchLocation(pin ? 'temporary' : 'clear', pin)}
                onUseSaved={() => changeSearchLocation('saved')} />
            <label className="reference-search-check"><input type="checkbox" checked={filters.inStock}
                onChange={event => updateFilters({ inStock: event.target.checked })} />{words.stock}</label>
            <label className="reference-search-check"><input type="checkbox" checked={filters.open}
                onChange={event => updateFilters({ open: event.target.checked })} />{words.open}</label>
            {canSort && <label className={mobile ? "reference-search-area" : "reference-search-sort"}>{t('الترتيب', 'Sort')}
                <select value={canCompare && comparing && filters.inStock && filters.sort === 'price' ? 'compare' : filters.sort} onChange={changeSort}>
                    <option value="recommended">{t('حسب التوفر', 'Availability')}</option>
                    <option value="price">{t('الأقل سعرًا', 'Lowest price')}</option>
                    <option value="rating">{t('الأعلى تقييمًا', 'Highest rated')}</option>
                    {canCompare && <option value="compare">{t('مقارنة الأسعار', 'Compare prices')}</option>}
                    {(hasLocation || (canCompare && onPickOnMap)) && <option value="distance">{t('الأقرب', 'Nearest')}</option>}
                </select>
            </label>}
            <button type="button" className="reference-search-reset" onClick={reset}>{t('مسح الفلاتر', 'Clear filters')}</button>
        </div>
    );
    return <>
        <div className="reference-query-form">
            <CustomerSearchField language={language} rememberSearch={!continuation} scan heroStyle scanHref={prescriptionUrl}
                id="medicine-query" inputRef={searchInput} value={input} onChange={event => setInput(event.target.value)}
                onSubmit={submitSearch} onSmartSearch={submitSmartSearch} />
            {mobile ? <button type="button" className="filter-toggle" aria-label={title} aria-haspopup="dialog"
                data-active={active || undefined} onClick={() => { delete drawer.current.dataset.closing; drawer.current.showModal(); }}>
                <CustomerIcon name="controls" />
            </button> : areas}
        </div>
        {mobile ? <FilterDrawer drawer={drawer} title={title} t={t}>
            {areas}
            {options}
        </FilterDrawer> : options}
    </>;
}
