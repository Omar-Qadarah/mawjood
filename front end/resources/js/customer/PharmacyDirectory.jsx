import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Icon, Notice } from '../admin/ui';
import { searchPharmacies } from '../services/pharmacyDirectory';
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
    title: 'تصفّح الصيدليات', filters: 'الفلاتر', clear: 'مسح الكل', search: 'ابحث باسم الصيدلية أو المدينة',
    find: 'بحث', governorate: 'المحافظة', city: 'المدينة', allGovernorates: 'جميع المحافظات', allCities: 'جميع المدن',
    pageSize: 'عدد العناصر في الصفحة', location: 'استخدم موقعي', locating: 'جارٍ تحديد موقعك…',
    nearest: 'الصيدليات الأقرب أولاً', unavailableLocation: 'تعذّر تحديد موقعك. يمكنك البحث حسب المدينة.',
    profile: 'عرض الصيدلية', count: n => `عدد الصيدليات: ${n}`, insurers: 'التأمين المقبول',
    loading: 'جارٍ تحميل الصيدليات…', error: 'تعذّر تحميل الصيدليات. يرجى المحاولة مرة أخرى.',
    empty: 'لا توجد صيدليات مطابقة.', cards: 'البطاقات', map: 'الخريطة', pages: 'صفحات الصيدليات',
    next: 'التالي', previous: 'السابق', page: (n, total) => `صفحة ${n} من ${total}`,
    mapLabel: 'خريطة الصيدليات المطابقة', mapLoading: 'جارٍ تحميل الخريطة…',
    mapUnavailable: 'الخريطة غير متاحة حاليًا.', noPins: 'لا توجد مواقع لعرضها على الخريطة.',
    cluster: n => `${n} صيدليات`, choosePharmacy: 'اختر صيدلية', closeDetails: 'إغلاق التفاصيل',
    directions: 'الاتجاهات', km: 'كم',
} : {
    title: 'Browse pharmacies', filters: 'Filters', clear: 'Clear all', search: 'Search by pharmacy name or city',
    find: 'Search', governorate: 'Governorate', city: 'City', allGovernorates: 'All governorates', allCities: 'All cities',
    pageSize: 'Items per page', location: 'Use my location', locating: 'Finding your location…',
    nearest: 'Closest pharmacies first', unavailableLocation: 'Location is unavailable. You can still search by city.',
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

function DirectoryFilters({ filters, cities, update, reset, locate, locating, location, locationError }) {
    return <aside className="directory-sidebar" aria-label={words.filters}>
        <div className="medicine-filter-heading">
            <h2>{words.filters}</h2><button type="button" className="text-button" onClick={reset}>{words.clear}</button>
        </div>
        <div className="medicine-filter-fields">
            <label><span>{words.governorate}</span><select value={filters.governorate} onChange={event => update({ governorate: event.target.value, city: '' })}>
                <option value="">{words.allGovernorates}</option>
                {governorates.map(name => <option key={name}>{name}</option>)}
            </select></label>
            <label><span>{words.city}</span><select value={filters.city} onChange={event => update({ city: event.target.value })}>
                <option value="">{words.allCities}</option>
                {cities.map(name => <option key={name}>{name}</option>)}
            </select></label>
            <label><span>{words.pageSize}</span><select value={filters.per_page} onChange={event => update({ per_page: Number(event.target.value) })}>
                {[6, 12, 24].map(size => <option key={size}>{size}</option>)}
            </select></label>
        </div>
        <button type="button" className="button secondary directory-locate" disabled={locating} onClick={locate}>
            <Icon name="location" size={18} />{locating ? words.locating : words.location}
        </button>
        {(location || locationError) && <p role="status">{locationError ? words.unavailableLocation : words.nearest}</p>}
    </aside>;
}

function Directory() {
    const [filters, setFilters] = useState(blankFilters);
    const [input, setInput] = useState('');
    const [location, setLocation] = useState(null);
    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState(false);
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [view, setView] = useState('cards');
    const [mapError, setMapError] = useState(false);
    const [error, setError] = useState(false);
    const [busy, setBusy] = useState(true);
    const locationRequest = useRef(0);
    const markMapUnavailable = useCallback(() => setMapError(true), []);

    useEffect(() => {
        const request = new AbortController();
        const includeMap = view === 'map';
        setBusy(true);
        setError(false);
        setMapError(false);
        searchPharmacies(root.dataset.searchUrl, { ...filters, ...location, page, include_map: includeMap }, request.signal)
            .then(data => { if (!request.signal.aborted) setResult(data); })
            .catch(() => { if (!request.signal.aborted) { setResult(null); setError(true); } })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [filters, location, page, view]);

    function update(change) {
        setPage(1);
        setFilters(current => ({ ...current, ...change }));
    }

    function reset() {
        locationRequest.current++;
        setLocating(false);
        setPage(1);
        setInput('');
        setFilters(blankFilters);
        setLocation(null);
        setLocationError(false);
    }

    function locate() {
        if (!navigator.geolocation) return setLocationError(true);
        const attempt = ++locationRequest.current;
        setLocating(true);
        setLocationError(false);
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            if (attempt !== locationRequest.current) return;
            setPage(1);
            setLocation({ latitude: coords.latitude, longitude: coords.longitude });
            setLocating(false);
        }, () => {
            if (attempt !== locationRequest.current) return;
            setLocationError(true);
            setLocating(false);
        }, { timeout: 8000 });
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
        </div>
        <DirectoryFilters {...{ filters, cities, update, reset, locate, locating, location, locationError }} />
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
                </> : mapError ? <Notice>{words.mapUnavailable}</Notice> : !pins?.length ? <p>{words.noPins}</p> :
                    <Suspense fallback={<p role="status">{words.mapLoading}</p>}>
                        <PharmacyMap pharmacies={pins} words={words} localizedName={nameOf} onUnavailable={markMapUnavailable} fitAll />
                    </Suspense>)}
            </div>
        </section>
    </main>;
}

createRoot(root).render(<Directory />);
