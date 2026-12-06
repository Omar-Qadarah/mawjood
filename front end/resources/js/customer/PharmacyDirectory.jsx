import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon, Notice } from '../admin/ui';
import { searchPharmacies } from '../services/pharmacyDirectory';
import CustomerSearchAddress from './CustomerSearchAddress';
import { AreaFields, PageSizeField, SearchFilterSidebar } from './MedicineSearchSidebar';
import { hasMapCoordinates } from './medicine-map-location';
import '../admin/admin.css';
import './reservation.css';
import './site.css';
import './medicine-results.css';
import './pharmacy-directory.css';

const PharmacyMap = lazy(() => import('./MedicineSearchMap'));
const root = document.getElementById('mawjood-directory');
const governorates = JSON.parse(root.dataset.places);
const arabic = document.documentElement.lang === 'ar';
const words = arabic ? {
    title: 'تصفّح الصيدليات', filters: 'الفلاتر', clear: 'مسح الكل', searchArea: 'منطقة البحث', search: 'ابحث باسم الصيدلية أو المدينة',
    find: 'بحث', governorate: 'المحافظة', city: 'المدينة', governorates: 'جميع المحافظات', cities: 'جميع المدن',
    perPage: 'عدد العناصر في الصفحة', nearest: 'الصيدليات الأقرب أولاً',
    profile: 'عرض الصيدلية', count: n => `عدد الصيدليات: ${n}`, insurers: 'التأمين المقبول',
    loading: 'جارٍ تحميل الصيدليات…', error: 'تعذّر تحميل الصيدليات. يرجى المحاولة مرة أخرى.',
    empty: 'لا توجد صيدليات مطابقة.', cards: 'البطاقات', map: 'الخريطة', pages: 'صفحات الصيدليات',
    next: 'التالي', previous: 'السابق', page: (n, total) => `صفحة ${n} من ${total}`,
    mapLabel: 'خريطة الصيدليات المطابقة', mapLoading: 'جارٍ تحميل الخريطة…',
    mapUnavailable: 'الخريطة غير متاحة حاليًا.', noPins: 'لا توجد مواقع لعرضها على الخريطة.',
    cluster: n => `${n} صيدليات`, choosePharmacy: 'اختر صيدلية', closeDetails: 'إغلاق التفاصيل',
    directions: 'الاتجاهات', km: 'كم',
} : {
    title: 'Browse pharmacies', filters: 'Filters', clear: 'Clear all', searchArea: 'Search area', search: 'Search by pharmacy name or city',
    find: 'Search', governorate: 'Governorate', city: 'City', governorates: 'All governorates', cities: 'All cities',
    perPage: 'Items per page', nearest: 'Closest pharmacies first',
    profile: 'View pharmacy', count: n => `${n} ${n === 1 ? 'pharmacy' : 'pharmacies'}`, insurers: 'Accepted insurers',
    loading: 'Loading pharmacies…', error: 'Could not load pharmacies. Please try again.',
    empty: 'No pharmacies match these filters.', cards: 'Cards', map: 'Map', pages: 'Pharmacy pages',
    next: 'Next', previous: 'Previous', page: (n, total) => `Page ${n} of ${total}`,
    mapLabel: 'Map of matching pharmacies', mapLoading: 'Loading map…',
    mapUnavailable: 'The map is currently unavailable.', noPins: 'No pharmacy locations to show on the map.',
    cluster: n => `${n} pharmacies`, choosePharmacy: 'Choose a pharmacy', closeDetails: 'Close pharmacy details',
    directions: 'Directions', km: 'km',
};
const nameOf = pharmacy => arabic ? pharmacy.name_ar || pharmacy.name_en : pharmacy.name_en;
const blankFilters = { city: '', governorate: '', search: '', per_page: 12 };
const directoryPageSizes = [6, 12, 24];

function PharmacyCard({ pharmacy, loading }) {
    const [cover, setCover] = useState(pharmacy.cover_url || pharmacy.photo_url);
    const [photo, setPhoto] = useState(pharmacy.photo_url || pharmacy.cover_url);
    const name = nameOf(pharmacy);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    return <article className="directory-card">
        <div className="directory-cover">{cover && <img src={cover} alt="" loading={loading} onError={() => setCover(null)} />}</div>
        <div className="directory-card-body">
            <div className="directory-avatar" aria-hidden="true">
                {initials}
                {photo && <img src={photo} alt="" loading={loading} onError={() => setPhoto(null)} />}
            </div>
            <h2><a href={pharmacy.profile_url}><bdi>{name}</bdi></a></h2>
            <p className="directory-city"><Icon name="location" size={16} /><bdi>{pharmacy.city}</bdi>
                {pharmacy.distance_km != null && <span>· {pharmacy.distance_km} {words.km}</span>}
            </p>
            <p><bdi>{pharmacy.address}</bdi></p>
            {pharmacy.accepted_insurers.length > 0 && <p>{words.insurers} · {pharmacy.accepted_insurers.join(', ')}</p>}
            <a className="button secondary directory-profile-link" href={pharmacy.profile_url} aria-label={words.profile + ' · ' + name}>
                {words.profile}
            </a>
        </div>
    </article>;
}

function Directory() {
    const [filters, setFilters] = useState(blankFilters);
    const [input, setInput] = useState('');
    const [location, setLocation] = useState(null);
    const [ignoreSavedLocation, setIgnoreSavedLocation] = useState(() => new URLSearchParams(window.location.search).get('location') === 'none');
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [view, setView] = useState('cards');
    const [mapError, setMapError] = useState(false);
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(true);
    const markMapUnavailable = useCallback(() => setMapError(true), []);

    useEffect(() => {
        const request = new AbortController();
        const includeMap = view === 'map';
        setBusy(true);
        setError(false);
        setMapError(false);
        searchPharmacies(root.dataset.searchUrl, {
            ...filters, ...location, page, include_map: includeMap, ignore_saved_location: ignoreSavedLocation,
        }, request.signal)
            .then(data => { if (!request.signal.aborted) setResult(data); })
            .catch(() => { if (!request.signal.aborted) { setResult(null); setError(true); } })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [filters, location, ignoreSavedLocation, page, view]);

    function update(change) {
        setPage(1);
        setFilters(current => ({ ...current, ...change }));
    }

    function reset() {
        setPage(1);
        setInput('');
        setFilters(blankFilters);
    }

    function updateLocation(pin, useSaved = false) {
        setPage(1);
        setLocation(pin);
        setIgnoreSavedLocation(!useSaved);
        const url = new URL(window.location.href);
        if (useSaved) url.searchParams.delete('location');
        else url.searchParams.set('location', 'none');
        window.history.replaceState(window.history.state, '', url);
    }

    const pharmacies = result?.pharmacies;
    const pins = useMemo(() => result?.map_points?.filter(hasMapCoordinates), [result]);
    const cities = result?.cities ?? [];
    return <main className="medicine-results directory-layout">
        <div className="directory-intro">
            <h1 id="directory-title">{words.title}</h1>
            <form className="medicine-search-field directory-search" role="search" onSubmit={event => {
                event.preventDefault();
                update({ search: input.trim() });
            }}>
                <input type="search" value={input} onChange={event => setInput(event.target.value)} maxLength={100}
                    dir="auto" aria-label={words.search} placeholder={words.search} />
                <button type="submit" className="button primary medicine-search-submit" aria-label={words.find}><Icon name="search" /></button>
            </form>
            <CustomerSearchAddress searchPin={location} location={result?.location} onPinChange={updateLocation}
                onUseSaved={() => updateLocation(null, true)} />
        </div>
        <SearchFilterSidebar className="directory-sidebar" words={words} onReset={reset} filters={<>
            <div className="medicine-filter-fields">
                <p className="medicine-filter-group-title">{words.searchArea}</p>
                <AreaFields {...{ filters, governorates, cities, words }} onChange={update} />
            </div>
            <PageSizeField label={words.perPage} value={filters.per_page} sizes={directoryPageSizes}
                onChange={per_page => update({ per_page })} />
        </>}>
            {result?.location?.source && <p className="directory-nearest" role="status">{words.nearest}</p>}
        </SearchFilterSidebar>
        <section className="directory-content" aria-labelledby="directory-title">
            <div className="directory-toolbar">
                <p role="status">{busy ? words.loading : pharmacies && words.count(pharmacies.total)}</p>
                <div className="directory-view-switch">
                    <button className="button secondary" type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>{words.cards}</button>
                    <button className="button secondary" type="button" aria-pressed={view === 'map'} onClick={() => setView('map')}>{words.map}</button>
                </div>
            </div>
            <Notice error>{error && words.error}</Notice>
            <div aria-busy={busy}>
                {!busy && pharmacies && (pharmacies.total === 0 ? <p>{words.empty}</p> : view === 'cards' ? <>
                    <div className="directory-card-grid">{pharmacies.data.map((pharmacy, index) => (
                        <PharmacyCard key={pharmacy.id} pharmacy={pharmacy} loading={index < 3 ? 'eager' : 'lazy'} />
                    ))}</div>
                    {pharmacies.last_page > 1 && <nav className="customer-list-pagination directory-pagination" aria-label={words.pages}>
                        <button type="button" className="button secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>{words.previous}</button>
                        <span>{words.page(page, pharmacies.last_page)}</span>
                        <button type="button" className="button secondary" disabled={page >= pharmacies.last_page} onClick={() => setPage(page + 1)}>{words.next}</button>
                    </nav>}
                </> : mapError ? <Notice error>{words.mapUnavailable}</Notice> : !pins?.length ? <p>{words.noPins}</p> :
                    <Suspense fallback={<p role="status">{words.mapLoading}</p>}>
                        <PharmacyMap pharmacies={pins} words={words} localizedName={nameOf} onUnavailable={markMapUnavailable} fitAll />
                    </Suspense>)}
            </div>
        </section>
    </main>;
}

createRoot(root).render(<Directory />);
