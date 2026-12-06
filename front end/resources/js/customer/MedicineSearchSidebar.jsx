import { Icon, Notice } from '../admin/ui';
import { places } from '../places';
import CustomerSearchAddress from './CustomerSearchAddress';

export const distances = [2, 5, 10, 20];
export const pageSizes = [6, 9, 12, 24];

export function PageSizeField({ value, onChange, label, sizes = pageSizes }) {
    return <label className="medicine-page-size">{label}
        <select value={value} onChange={event => onChange(Number(event.target.value))}>
            {sizes.map(size => <option key={size} value={size}>{size}</option>)}
        </select>
    </label>;
}

export function matchingGovernorates(results) {
    return Object.keys(places).filter(name => results?.cities_by_governorate?.[name]?.length > 0);
}

export function AreaFields({ filters, governorates, cities, onChange, words }) {
    const cityOptions = [...new Set([...cities, ...(filters.city ? [filters.city] : [])])];

    return <>
        <label>{words.governorate}<select value={governorates.includes(filters.governorate) ? filters.governorate : ''}
            disabled={governorates.length === 0} onChange={event => {
            const governorate = event.target.value;
            onChange({ governorate, city: '' });
        }}>
            <option value="">{words.governorates}</option>
            {governorates.map(name => <option key={name} value={name}>{name}</option>)}
        </select></label>
        <label>{words.city}<select value={filters.city} disabled={cityOptions.length === 0} onChange={event => {
            const city = event.target.value;
            onChange({ city });
        }}>
            <option value="">{words.cities}</option>
            {cityOptions.map(city => <option key={city} value={city}>{city}</option>)}
        </select></label>
    </>;
}

export function FilterFields({ filters, results, insurers, browseMode, onChange, words, arabic }) {
    const hasArea = Boolean(filters.governorate || filters.city);
    const governorates = matchingGovernorates(results);
    const cities = filters.governorate ? results?.cities_by_governorate[filters.governorate] ?? [] : results?.cities ?? [];

    return <div className="medicine-filter-fields">
        <AreaFields {...{ filters, governorates, cities, words }} onChange={area => {
            onChange({ ...area, radius: area.governorate || area.city ? 'all' : filters.radius });
        }} />
        <label>{arabic ? 'شركة التأمين' : 'Insurance company'}<select value={filters.insurer} onChange={event => onChange({ insurer: event.target.value })}>
            <option value="none">{arabic ? 'بدون تأمين' : 'No insurance'}</option>
            <option value="">{arabic ? 'جميع شركات التأمين' : 'All insurers'}</option>
            {filters.insurer && filters.insurer !== 'none' && !insurers.some(insurer => String(insurer.id) === filters.insurer) &&
                <option value={filters.insurer} disabled>{arabic ? 'شركة تأمين غير متاحة' : 'Unavailable insurer'}</option>}
            {insurers.map(insurer => <option key={insurer.id} value={insurer.id}>{insurer.name}</option>)}
        </select></label>
        <label>{words.distance}<select value={hasArea ? 'all' : filters.radius} disabled={hasArea}
            onChange={event => onChange({ radius: event.target.value === 'all' ? 'all' : Number(event.target.value) })}>
            {distances.map(distance => <option key={distance} value={distance}>{distance} {words.km}</option>)}
            <option value="all">{words.allJordan}</option>
        </select></label>
        <label className="medicine-filter-check"><input type="checkbox" checked={filters.inStock}
            onChange={event => onChange({ inStock: event.target.checked })} />{words.stock}</label>
        <label className="medicine-filter-check"><input type="checkbox" checked={filters.open}
            onChange={event => onChange({ open: event.target.checked })} />{words.open}</label>
        {!browseMode && <p className="medicine-sort-note"><Icon name="adjust" size={16} />{words.sort}</p>}
    </div>;
}

export function SearchFilterSidebar({ words, onReset, filters, children, className = '' }) {
    return <aside className={`medicine-filter-sidebar ${className}`.trim()} aria-label={words.filters}>
        <div className="medicine-sidebar-controls">
            <div className="medicine-filters">
                <div className="medicine-filter-heading">
                    <h2><Icon name="adjust" size={17} />{words.filters}</h2>
                    <button type="button" onClick={onReset}>{words.clear}</button>
                </div>
                {filters}
            </div>
            {children}
        </div>
    </aside>;
}

export default function MedicineSearchSidebar({
    words, arabic, filters, results, insurers, browseMode, onChange, onReset,
    perPage, onPageSizeChange, searchPin, onPinChange, insurersError,
}) {
    return <SearchFilterSidebar words={words} onReset={onReset} filters={<>
        <FilterFields {...{ filters, results, insurers, browseMode, onChange, words, arabic }} />
        <PageSizeField value={perPage} onChange={onPageSizeChange} label={words.perPage} />
    </>}>
        <CustomerSearchAddress searchPin={searchPin} onPinChange={onPinChange} />
        {insurersError && <Notice error>{arabic ? 'تعذّر تحميل شركات التأمين.' : 'Could not load insurers.'}</Notice>}
    </SearchFilterSidebar>;
}
