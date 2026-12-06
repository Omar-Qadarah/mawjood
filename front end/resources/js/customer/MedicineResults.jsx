import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Icon, Notice } from '../admin/ui';
import { places } from '../places';
import SmartMedicineSearch from './SmartMedicineSearch';
import { request } from '../services/laravel';
import MedicineSearchSidebar, { distances, FilterFields, matchingGovernorates, PageSizeField, pageSizes } from './MedicineSearchSidebar';
import { listPublicInsurers } from '../services/insurance';
import { hasMapCoordinates, pharmacyDirectionsUrl } from './medicine-map-location';
import './site.css';
import './medicine-results.css';

const mobileLayout = window.matchMedia('(max-width: 760px)');
const defaultPageSizes = { cards: mobileLayout.matches ? 6 : 9, list: 6 };
const params = new URLSearchParams(window.location.search);
const initialView = params.get('catalog_view') === 'list' ? 'list' : 'cards';
const arabic = document.documentElement.lang === 'ar';
const words = arabic ? {
    didYouMean: 'هل تقصد', questionMark: '؟',
    title: 'البحث عن الأدوية', name: 'اسم الدواء', search: 'بحث', filters: 'الفلاتر', close: 'إغلاق الفلاتر',
    catalog: 'تصفّح الأدوية', findPharmacies: 'اعثر على الصيدليات', backToCatalog: 'عرض جميع الأدوية',
    cards: 'بطاقات', list: 'قائمة', view: 'طريقة العرض', perPage: 'عدد العناصر في الصفحة',
    pharmacyResults: 'الصيدليات المطابقة', pharmacyProfile: 'صفحة الصيدلية',
    switchToList: 'التبديل إلى عرض القائمة', switchToCards: 'التبديل إلى عرض البطاقات',
    showMap: 'عرض الخريطة', backToResults: 'العودة إلى النتائج', mapLabel: 'خريطة الصيدليات المطابقة',
    mapLoading: 'جارٍ تحميل الخريطة…', mapUnavailable: 'الخريطة غير متاحة. يمكنك فتح الاتجاهات من النتائج.',
    noMapPoints: 'لا توجد مواقع لعرضها على الخريطة.',
    unmapped: count => `${count} من الصيدليات لا تظهر على الخريطة. اعرض القائمة لرؤية كل النتائج.`,
    choosePharmacy: 'اختر صيدلية', cluster: count => `${count} صيدليات في هذا الموقع`,
    closeDetails: 'إغلاق تفاصيل الصيدلية', closed: 'مغلق الآن',
    catalogEmpty: 'لا توجد أدوية تطابق هذه الفلاتر.',
    catalogCount: count => `${count} من عبوات الأدوية`,
    clear: 'مسح الكل', governorate: 'المحافظة', governorates: 'جميع المحافظات', city: 'المدينة', cities: 'جميع المدن', distance: 'المسافة', km: 'كم',
    allJordan: 'كل الأردن', noPharmacies: 'لا توجد صيدليات تطابق هذه الفلاتر.',
    stock: 'المتوفر فقط', open: 'مفتوح الآن', sort: 'الأقرب مع توفر الدواء', apply: 'عرض النتائج',
    available: 'متوفر', low: 'كمية محدودة', unavailable: 'غير متوفر', directions: 'الاتجاهات', call: 'اتصال بالصيدلية',
    add: 'إضافة إلى الحجز', added: 'تمت الإضافة', details: 'تفاصيل الدواء', showPhoto: 'عرض صورة الدواء',
    form: 'الشكل الدوائي', strength: 'التركيز', package: 'حجم العبوة',
    previous: 'السابق', next: 'التالي', loading: 'جارٍ البحث…', empty: 'لم نجد أدوية مطابقة بهذه الفلاتر.',
    pageNumber: 'رقم الصفحة', pageOf: 'من', go: 'انتقال', pagination: 'صفحات النتائج',
    pageRange: last => `أدخل رقم صفحة من 1 إلى ${last}.`,
    local: 'أقرب الصيدليات التي تتوفر لديها الأدوية',
    expanded: 'لم نجد نتائج ضمن المسافة المختارة. وسّعنا البحث إلى 20 كم.',
    country: 'لم نجد نتائج ضمن 20 كم. وسّعنا البحث ليشمل جميع أنحاء الأردن.',
    area: area => `نعرض جميع النتائج المطابقة في ${area}.`,
    nationwide: 'نعرض النتائج المطابقة في جميع أنحاء الأردن.',
    country_without_address: 'اختر موقعًا لتطبيق فلتر المسافة.',
} : {
    didYouMean: 'Did you mean', questionMark: '?',
    title: 'Medicine search', name: 'Medicine name', search: 'Search', filters: 'Filters', close: 'Close filters',
    catalog: 'Browse medicines', findPharmacies: 'Find pharmacies', backToCatalog: 'Browse all medicines',
    cards: 'Cards', list: 'List', view: 'Display view', perPage: 'Items per page',
    pharmacyResults: 'Pharmacy results', pharmacyProfile: 'Pharmacy profile',
    switchToList: 'Switch to List view', switchToCards: 'Switch to Cards view',
    showMap: 'Show map', backToResults: 'Back to results', mapLabel: 'Map of matching pharmacies',
    mapLoading: 'Loading map…', mapUnavailable: 'The map is unavailable. You can still open Directions from the results.',
    noMapPoints: 'There are no locations to display on the map.',
    unmapped: count => count === 1 ? '1 matching pharmacy has no map pin. View the list to see all results.'
        : `${count} matching pharmacies have no map pins. View the list to see all results.`,
    choosePharmacy: 'Choose a pharmacy', cluster: count => `${count} pharmacies at this location`,
    closeDetails: 'Close pharmacy details', closed: 'Closed now',
    catalogEmpty: 'No medicine packages match these filters.',
    catalogCount: count => `${count} medicine ${count === 1 ? 'package' : 'packages'}`,
    clear: 'Clear all', governorate: 'Governorate', governorates: 'All governorates', city: 'City', cities: 'All cities', distance: 'Distance', km: 'km',
    allJordan: 'All Jordan', noPharmacies: 'No pharmacies match these filters.',
    stock: 'In stock only', open: 'Open now', sort: 'Nearest with stock', apply: 'Show results',
    available: 'In stock', low: 'Low stock', unavailable: 'Out of stock', directions: 'Directions', call: 'Call pharmacy',
    add: 'Add to reservation', added: 'Added', details: 'Medicine details', showPhoto: 'Show medicine photo',
    form: 'Dosage form', strength: 'Strength', package: 'Pack size',
    previous: 'Previous', next: 'Next', loading: 'Searching…', empty: 'No medicines match these filters.',
    pageNumber: 'Page number', pageOf: 'of', go: 'Go', pagination: 'Results pages',
    pageRange: last => `Enter a page number from 1 to ${last}.`,
    local: 'Nearest pharmacies with stock',
    expanded: 'No matches within the selected distance. Showing results within 20 km.',
    country: 'No matches within 20 km. Showing results across Jordan.',
    area: area => `Showing all matching results in ${area}.`,
    nationwide: 'Showing matching results across Jordan.',
    country_without_address: 'Choose a location to apply the distance filter.',
};

const defaultFilters = { governorate: '', city: '', insurer: '', radius: 20, inStock: false, open: false };
const initialInsurerId = params.get('insurer_id');
const initialGovernorate = params.get('governorate');
const initialFilters = {
    governorate: Object.hasOwn(places, initialGovernorate) ? initialGovernorate : '',
    city: (params.get('city') ?? '').slice(0, 100),
    insurer: params.get('no_insurance') === '1' ? 'none'
        : /^[1-9]\d{0,18}$/.test(initialInsurerId ?? '') ? initialInsurerId : defaultFilters.insurer,
    radius: distances.includes(Number(params.get('radius'))) ? Number(params.get('radius')) : defaultFilters.radius,
    inStock: params.get('in_stock') === '1',
    open: params.get('open_now') === '1',
};
if (initialFilters.governorate || initialFilters.city || params.get('radius') === 'all') initialFilters.radius = 'all';
const packageImage = document.getElementById('mawjood-reserve')?.dataset.packageImage;
const localizedName = item => (arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar) ?? '';

function MapLoadFailure({ onUnavailable }) {
    useEffect(onUnavailable, [onUnavailable]);
    return null;
}

const MedicineSearchMap = lazy(() => import('./MedicineSearchMap').catch(() => ({ default: MapLoadFailure })));

function ResultsPagination({ current, last, loading, onPage }) {
    const [value, setValue] = useState(String(current));
    const [error, setError] = useState(false);

    function jump(event) {
        event.preventDefault();
        const digits = value.trim().replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10));
        const target = Number(digits);
        if (!/^\d+$/.test(digits) || !Number.isSafeInteger(target) || target < 1 || target > last) {
            setError(true);
            return;
        }
        setError(false);
        setValue(String(target));
        onPage(target);
    }

    return <nav className="customer-list-pagination medicine-pagination" aria-label={words.pagination}>
        <button type="button" className="button secondary" disabled={loading || current <= 1}
            onClick={() => onPage(current - 1)}>{words.previous}</button>
        <form className="medicine-page-jump" onSubmit={jump}>
            <input type="text" inputMode="numeric" dir="ltr" autoComplete="off" maxLength={10}
                aria-label={words.pageNumber} aria-invalid={error}
                aria-describedby={error ? 'medicine-page-error' : 'medicine-page-count'}
                disabled={loading} value={value} onChange={event => { setValue(event.target.value); setError(false); }} />
            <span id="medicine-page-count">{words.pageOf} <bdi>{last}</bdi></span>
            <button type="submit" className="button secondary" disabled={loading}>{words.go}</button>
        </form>
        <button type="button" className="button secondary" disabled={loading || current >= last}
            onClick={() => onPage(current + 1)}>{words.next}</button>
        {error && <p id="medicine-page-error" className="medicine-page-error" role="alert">{words.pageRange(last)}</p>}
    </nav>;
}

function MedicinePackageImage({ photo, ...attributes }) {
    function usePlaceholder(event) {
        const image = event.currentTarget;
        if (image.getAttribute('src') !== packageImage) image.src = packageImage;
    }

    return <img src={photo || packageImage} onError={usePlaceholder} loading="lazy" alt="" {...attributes} />;
}

function CatalogCard({ medicine, onSelect, listView }) {
    const [flipped, setFlipped] = useState(false);
    const detailsId = useId();
    const name = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
    const packSize = medicine.pack_size ? Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '') : '';
    const photo = <div className="medicine-catalog-picture"><MedicinePackageImage photo={medicine.photo_url} width="144" height="100" /></div>;
    const findPharmacies = <button type="button" className="medicine-catalog-find" aria-label={words.findPharmacies + ' · ' + name}
        onClick={() => onSelect(medicine.id, name)}>{words.findPharmacies}</button>;

    if (listView) return <article className="medicine-catalog-card">
        {photo}
        <div className="medicine-catalog-copy">
            <h3><bdi>{name}</bdi></h3>
            <p className="medicine-meta">
                <bdi>{medicine.strength_text}</bdi>
                {medicine.strength_text && packSize && ' · '}
                {packSize && <bdi>{packSize}</bdi>}
            </p>
            {findPharmacies}
        </div>
    </article>;

    return <article className="medicine-catalog-card medicine-catalog-flip" data-flipped={flipped}>
        <div className="medicine-catalog-faces">
            {photo}
            <div id={detailsId} className="medicine-catalog-back" aria-hidden={!flipped}>
                {photo}
                <h3><bdi>{name}</bdi></h3>
                <dl>
                    {[[words.strength, medicine.strength_text], [words.form, medicine.dosage_form], [words.package, packSize]]
                        .filter(([, value]) => value).map(([label, value]) => <div key={label}>
                            <dt>{label}</dt><dd><bdi>{value}</bdi></dd>
                        </div>)}
                </dl>
            </div>
        </div>
        <button type="button" className="medicine-catalog-toggle" aria-label={(flipped ? words.showPhoto : words.details) + ' · ' + name}
            aria-expanded={flipped} aria-controls={detailsId} onClick={() => setFlipped(current => !current)}>
            <span><Icon name={flipped ? 'viewOff' : 'view'} /></span>
        </button>
        {!flipped && findPharmacies}
    </article>;
}

function PharmacyCard({ pharmacy, busy, cart, onAdd, compact, mapFallback = false }) {
    const [details, setDetails] = useState(null);
    const [photo, setPhoto] = useState(pharmacy.photo_url);
    const name = localizedName(pharmacy);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    const IdentityTag = compact ? 'span' : 'div';
    const identity = <IdentityTag className="medicine-identity">
        <span className="medicine-pharmacy-photo" aria-hidden="true">
            {photo ? <img src={photo} alt="" onError={() => setPhoto(null)} /> : initials}
        </span>
        <IdentityTag className="medicine-pharmacy-info">
            {compact ? <strong className="medicine-pharmacy-name"><bdi>{name}</bdi></strong>
                : <h2><a className="medicine-profile-link" href={pharmacy.profile_url}><bdi>{name}</bdi></a></h2>}
            <span className="medicine-meta"><bdi>{pharmacy.city}</bdi>{pharmacy.distance_km !== null && <> · {pharmacy.distance_km} {words.km}</>}</span>
            {pharmacy.insurance_companies?.length > 0 && <span className="medicine-meta medicine-insurers">
                {arabic ? 'التأمين المقبول' : 'Accepted insurers'} · <bdi>{pharmacy.insurance_companies.map(insurer => insurer.name).join(' · ')}</bdi>
            </span>}
        </IdentityTag>
    </IdentityTag>;
    const actions = <div className="medicine-actions">
        {compact && <a className="medicine-icon" href={pharmacy.profile_url} title={words.pharmacyProfile}
            aria-label={words.pharmacyProfile + ' · ' + name}><Icon name="pharmacies" /></a>}
        <a className={mapFallback ? 'medicine-icon medicine-fallback-directions' : 'medicine-icon'}
            href={pharmacyDirectionsUrl(pharmacy)} target="_blank" rel="noopener noreferrer"
            title={words.directions} aria-label={words.directions}><Icon name="location" />{mapFallback && words.directions}</a>
        {pharmacy.phone && <a className="medicine-icon" href={'tel:' + pharmacy.phone}
            title={words.call} aria-label={words.call}>
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M6 3h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3Z"/></svg>
        </a>}
    </div>;
    const packages = pharmacy.listings.length > 0 && <ul className="medicine-packages">
            {pharmacy.listings.map(listing => {
                const { medicine } = listing;
                const title = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
                const added = cart.some(line => line.listing.id === listing.id);
                const shown = details === listing.id;
                const stock = listing.stock_status ?? (listing.available_quantity > 0 ? 'available' : 'unavailable');
                const information = 'medicine-listing-' + listing.id;
                const packSize = medicine.pack_size && Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '');
                return <li key={listing.id}>
                    <div className="medicine-package">
                        <div className="medicine-identity"><MedicinePackageImage photo={medicine.photo_url} className="medicine-package-photo" width="62" height="47" />
                            <div>
                                <h3>{title}</h3>
                                <p className="medicine-meta">
                                    {medicine.strength_text && <bdi>{medicine.strength_text}</bdi>}
                                    {medicine.strength_text && packSize && ' · '}
                                    {packSize && <bdi>{packSize}</bdi>}
                                </p>
                            </div>
                        </div>
                        <div><strong><bdi>{listing.selling_price} {listing.currency}</bdi></strong><span className={'medicine-stock ' + stock}>{words[stock]}</span></div>
                        <div className="medicine-actions">
                            <button type="button" className="medicine-icon medicine-add" title={added ? words.added : words.add}
                                aria-label={(added ? words.added : words.add) + ' · ' + title} disabled={busy || added || stock === 'unavailable'
                                    || (cart.length > 0 && cart[0].listing.pharmacy.id !== pharmacy.id)}
                                onClick={() => onAdd(listing)}><Icon name={added ? 'check' : 'plus'} /></button>
                            <button type="button" className="medicine-icon" aria-expanded={shown} aria-controls={information}
                                title={words.details} aria-label={words.details + ' · ' + title}
                                onClick={() => setDetails(shown ? null : listing.id)}><Icon name={shown ? 'viewOff' : 'view'} /></button>
                        </div>
                    </div>
                    <dl id={information} className="medicine-package-details" hidden={!shown}>
                        {[[words.strength, medicine.strength_text], [words.form, medicine.dosage_form], [words.package, packSize]]
                            .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
                    </dl>
                </li>;
            })}
        </ul>;
    if (compact) return <details className="medicine-pharmacy medicine-pharmacy-list-row">
        <summary className="medicine-pharmacy-header">{identity}<Icon name="chevron" /></summary>
        <div className="medicine-pharmacy-list-actions">{actions}</div>
        {packages}
    </details>;

    return <article className="medicine-pharmacy">
        <header className="medicine-pharmacy-header">{identity}{actions}</header>
        {packages}
    </article>;
}

export default function MedicineResults({ startingSearch, busy, cart, onAdd, canSaveAddress = true }) {
    const [input, setInput] = useState(startingSearch);
    const [search, setSearch] = useState(startingSearch);
    const [corrected, setCorrected] = useState(() => Boolean(startingSearch) && params.get('smart_correction') === '1');
    const [medicineId, setMedicineId] = useState(() => {
        const id = params.get('medicine_id');
        return /^[1-9]\d{0,18}$/.test(id ?? '') ? id : null;
    });
    const [filters, setFilters] = useState(initialFilters);
    const [draft, setDraft] = useState(initialFilters);
    const [draftSize, setDraftSize] = useState(null);
    const [page, setPage] = useState(1);
    const [view, setView] = useState(initialView);
    const [mapOpen, setMapOpen] = useState(false);
    const [mapFailed, setMapFailed] = useState(false);
    const [sizes, setSizes] = useState(() => {
        const size = Number(params.get('per_page'));
        return pageSizes.includes(size) ? { ...defaultPageSizes, [initialView]: size } : defaultPageSizes;
    });
    const [results, setResults] = useState(null);
    const [insurers, setInsurers] = useState([]);
    const [insurersError, setInsurersError] = useState(false);
    const [searchPin, setSearchPin] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const dialog = useRef(null);
    const sheetTrigger = useRef(null);
    const searchInput = useRef(null);
    const mobileMapBack = useRef(null);
    const mapTrigger = useRef(null);
    const openedBy = useRef(null);
    const browseMode = !search && !medicineId;
    const browsePharmacies = browseMode && filters.radius === 'all';
    const perPage = sizes[view];
    const mapPoints = results?.map_points;
    const pins = useMemo(() => (mapPoints ?? []).filter(hasMapCoordinates), [mapPoints]);
    const missingPins = (mapPoints?.length ?? 0) - pins.length;
    const mapUnavailable = useCallback(() => setMapFailed(true), []);

    useEffect(() => {
        const controller = new AbortController();
        listPublicInsurers(controller.signal)
            .then(({ data }) => setInsurers(data))
            .catch(() => { if (!controller.signal.aborted) setInsurersError(true); });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (mapOpen && mobileLayout.matches) mobileMapBack.current?.focus({ preventScroll: true });
    }, [mapOpen]);

    useEffect(() => {
        const controller = new AbortController();
        const query = new URLSearchParams({ group_by: 'pharmacy', page, per_page: perPage, radius: filters.radius,
            in_stock: filters.inStock ? '1' : '0', open_now: filters.open ? '1' : '0' });
        if (search) query.set('search', search);
        if (medicineId) query.set('medicine_id', medicineId);
        if (browsePharmacies) query.set('browse_pharmacies', '1');
        if (filters.governorate) query.set('governorate', filters.governorate);
        if (filters.city) query.set('city', filters.city);
        if (filters.insurer && filters.insurer !== 'none') query.set('insurer_id', filters.insurer);
        else query.set('no_insurance', filters.insurer === 'none' ? '1' : '0');
        if (mapOpen) query.set('include_map', '1');
        if (searchPin) {
            query.set('latitude', searchPin.latitude);
            query.set('longitude', searchPin.longitude);
        }
        const url = new URL(window.location.href);
        for (const name of ['search', 'medicine_id', 'radius', 'governorate', 'city', 'insurer_id', 'no_insurance', 'in_stock', 'open_now']) {
            const value = query.get(name);
            if (value === null) url.searchParams.delete(name);
            else url.searchParams.set(name, value);
        }
        if (corrected) url.searchParams.set('smart_correction', '1');
        else url.searchParams.delete('smart_correction');
        url.searchParams.set('catalog_view', view);
        url.searchParams.set('per_page', perPage);
        window.history.replaceState(window.history.state, '', url);
        const languageLink = document.querySelector('[data-customer-language]');
        if (languageLink) {
            url.searchParams.set('lang', arabic ? 'en' : 'ar');
            languageLink.href = url.href;
        }
        setLoading(true);
        setError('');
        setMapFailed(false);
        const requestResults = () => request('/medicines/search', { query, signal: controller.signal });
        requestResults().catch(async exception => {
            if (!mapOpen || controller.signal.aborted) throw exception;
            query.delete('include_map');
            const response = await requestResults();
            if (!controller.signal.aborted) setMapFailed(true);
            return response;
        }).then(response => {
            if (controller.signal.aborted) return;
            if (filters.governorate && !matchingGovernorates(response).includes(filters.governorate)) {
                updateFilters({ governorate: '', city: '' });
                return;
            }
            if (!mapOpen && page > response.meta.last_page) {
                setPage(response.meta.last_page);
                return;
            }
            setResults(response);
        }).catch(exception => {
            if (controller.signal.aborted) return;
            setResults(null);
            setError(exception.message);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [search, medicineId, filters, page, view, perPage, mapOpen, searchPin, browsePharmacies, corrected]);

    function updateFilters(change) {
        setPage(1);
        setFilters(current => ({ ...current, ...change }));
    }

    function changePageSize(size) {
        setPage(1);
        setSizes(current => ({ ...current, [view]: size }));
    }

    function submitSearch(event) {
        event.preventDefault();
        showSearch(input.trim());
    }

    function showSearch(term, id = null, wasCorrected = false) {
        setCorrected(wasCorrected);
        setMapOpen(false);
        setInput(term);
        setPage(1);
        setSearch(term);
        setMedicineId(id);
    }

    function openFilters(event) {
        openedBy.current = event.currentTarget;
        setDraft(filters);
        setDraftSize(perPage);
        dialog.current.showModal();
    }

    function closeMap() {
        setMapOpen(false);
        requestAnimationFrame(() => mapTrigger.current?.focus({ preventScroll: true }));
    }

    const browsing = results?.meta.view === 'catalog';
    const scope = results?.meta.scope;

    const showPharmacyList = !mapOpen || mapFailed;
    const layoutLabel = view === 'cards' ? words.switchToList : words.switchToCards;

    return <section className={'medicine-results' + (mapOpen ? ' medicine-map-open' : '')} aria-labelledby="medicine-results-title"
        onKeyDown={event => { if (mapOpen && event.key === 'Escape' && !dialog.current?.open) closeMap(); }}>
        <div className="medicine-search-layout">
            <div className="medicine-search-intro">
                <h1 className="sr-only" id="medicine-results-title">{words.title}</h1>
                <div className="medicine-search-controls">
                    <form className="medicine-search-field" role="search" onSubmit={submitSearch}>
                        <button type="button" className="medicine-filter-trigger" ref={sheetTrigger} aria-haspopup="dialog"
                            title={words.filters} aria-label={words.filters} onClick={openFilters}><Icon name="adjust" /></button>
                        <input ref={searchInput} type="search" aria-label={words.name} placeholder={words.name} dir="auto" maxLength={150} value={input}
                            onChange={event => setInput(event.target.value)} />
                        <button className="button primary medicine-search-submit" type="submit" aria-label={words.search}
                            title={words.search}><Icon name="search" /></button>
                    </form>
                    <SmartMedicineSearch getInput={() => searchInput.current} onSearch={(term, changed) => showSearch(term, null, changed)} />
                </div>
                {!mapOpen && <Notice error>{error}</Notice>}
            </div>
            <MedicineSearchSidebar {...{ words, arabic, filters, results, insurers, browseMode, perPage,
                searchPin, canSaveAddress, insurersError }}
                onChange={updateFilters} onPageSizeChange={changePageSize} onSaved={() => updateFilters({})}
                onReset={() => { updateFilters(defaultFilters); changePageSize(defaultPageSizes[view]); }}
                onPinChange={pin => { setPage(1); setSearchPin(pin); }} />
            <div className="medicine-result-list" aria-busy={loading}>
                {mapOpen && <div className="medicine-mobile-map-toolbar">
                    <button type="button" className="medicine-icon medicine-map-back" ref={mobileMapBack} aria-label={words.backToResults}
                        title={words.backToResults} onClick={closeMap}><Icon name="arrow" /></button>
                    <h2>{words.mapLabel}</h2>
                    <button type="button" className="medicine-icon" aria-haspopup="dialog" aria-label={words.filters}
                        title={words.filters} onClick={openFilters}><Icon name="adjust" /></button>
                </div>}
                <div className="medicine-catalog-toolbar">
                    <h2 className="medicine-catalog-title" id="medicine-catalog-title">{browseMode && !browsePharmacies ? words.catalog : words.pharmacyResults}</h2>
                    <div className="medicine-result-actions">
                        {(!browseMode || browsePharmacies) && !mapOpen && <button type="button" className="medicine-icon"
                            aria-label={words.backToCatalog} title={words.backToCatalog}
                            onClick={() => {
                                setSearchPin(null);
                                updateFilters(defaultFilters);
                                showSearch('');
                            }}><Icon name="medicines" /></button>}
                        <button type="button" className={'medicine-icon' + (mapOpen ? ' medicine-map-back' : '')}
                            ref={mapTrigger} aria-label={mapOpen ? words.backToResults : words.showMap}
                            title={mapOpen ? words.backToResults : words.showMap} onClick={mapOpen ? closeMap : () => setMapOpen(true)}>
                            {mapOpen ? <Icon name="arrow" /> : <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"
                                fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15" />
                            </svg>}
                        </button>
                        {!mapOpen && <button type="button" className="medicine-icon" aria-label={layoutLabel} title={layoutLabel}
                            onClick={() => { setPage(1); setView(view === 'cards' ? 'list' : 'cards'); }}>
                            <Icon name={view === 'cards' ? 'menu' : 'overview'} />
                        </button>}
                    </div>
                </div>
                {mapOpen && <Notice error>{error}</Notice>}
                {!mapOpen && corrected && <p role="status" className="medicine-smart-correction">
                    {words.didYouMean} <strong><bdi>{search}</bdi></strong>{words.questionMark}
                </p>}
                {loading ? <p role="status">{words.loading}</p> : results && <>
                    <p role="status">
                        {scope === 'area' ? (results.data.length > 0 ? words.area(filters.city || filters.governorate) : null)
                            : browsing && scope === 'local' ? null : words[scope]}
                        {results.data.length === 0 && <span className="medicine-empty-message">
                            {browsePharmacies ? words.noPharmacies : browsing ? words.catalogEmpty : words.empty}
                        </span>}
                    </p>
                    {mapOpen && mapFailed && <p role="status" className="medicine-map-notice">{words.mapUnavailable}</p>}
                    {browsing && showPharmacyList ? <section aria-labelledby="medicine-catalog-title">
                        <p className="medicine-meta">{words.catalogCount(results.meta.total)}</p>
                        <div className={'medicine-catalog-grid' + (view === 'list' ? ' medicine-catalog-list' : '')}>
                            {results.data.map(medicine => <CatalogCard key={medicine.id} medicine={medicine} listView={view === 'list'}
                                onSelect={(id, name) => showSearch(name, String(id))} />)}
                        </div>
                    </section> : showPharmacyList ? <>
                        {results.data.map(pharmacy => <PharmacyCard key={pharmacy.id} pharmacy={pharmacy} busy={busy}
                            cart={cart} onAdd={onAdd} compact={!mapOpen && view === 'list'} mapFallback={mapOpen} />)}
                    </> : <>
                        {missingPins > 0 && <p role="status" className="medicine-map-notice">{words.unmapped(missingPins)}</p>}
                        {!pins.length ? <p role="status" className="medicine-map-notice">{words.noMapPoints}</p>
                            : <Suspense fallback={<p role="status">{words.mapLoading}</p>}>
                                <MedicineSearchMap pharmacies={pins} words={words} localizedName={localizedName}
                                    onUnavailable={mapUnavailable} fitAll={scope !== 'local' && scope !== 'expanded'} />
                            </Suspense>}
                    </>}
                </>}
                {showPharmacyList && results?.meta.last_page > 1 && <ResultsPagination key={results.meta.current_page + ':' + results.meta.last_page}
                    current={results.meta.current_page} last={results.meta.last_page} loading={loading} onPage={setPage} />}
            </div>
        </div>
        <dialog ref={dialog} className="medicine-filter-sheet" aria-labelledby="medicine-mobile-filters"
            onClose={() => (openedBy.current ?? sheetTrigger.current)?.focus()}>
            <div className="medicine-filter-heading"><h2 id="medicine-mobile-filters">{words.filters}</h2>
                <button type="button" onClick={() => { setDraft(defaultFilters); setDraftSize(defaultPageSizes[view]); }}>{words.clear}</button>
                <button type="button" className="medicine-icon" aria-label={words.close} onClick={() => dialog.current.close()}><Icon name="close" /></button></div>
            <FilterFields filters={draft} results={results} insurers={insurers} browseMode={browseMode} words={words} arabic={arabic}
                onChange={change => setDraft(current => ({ ...current, ...change }))} />
            <PageSizeField value={draftSize ?? perPage} onChange={setDraftSize} label={words.perPage} />
            <button type="button" className="button primary" onClick={() => {
                updateFilters(draft);
                if (draftSize !== null) changePageSize(draftSize);
                dialog.current.close();
            }}>{words.apply}</button>
        </dialog>
    </section>;
}
