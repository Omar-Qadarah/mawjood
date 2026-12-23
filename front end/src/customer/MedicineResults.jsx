import { RecentViews } from './ProfileActions';
import SearchSuggestions from './SearchSuggestions';
import useCardMotion from './useCardMotion';
import QuickSearchOptions from './QuickSearchOptions';
import { lastPin, rememberPin } from './searchPin';
import { useLocation } from 'react-router';
import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLiveStock } from '../hooks/useLiveRead.js';
import { Notice } from '../admin/ui';
import { places } from '../places';
import { searchPrescriptionPharmacies } from '../services/prescriptions';
import { PharmacyMatch } from './PrescriptionPharmacyResults';
import useMobileLayout from './useMobileLayout';
import MedicineSearchControls from './MedicineSearchControls';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';
import { arabic, localizedName, words } from './medicineSearchLocale.js';
import PharmacyCard, { pharmacyProfileUrl } from './PharmacyCard.jsx';
import ResultsPagination from './ResultsPagination.jsx';
import SearchResultSummary from './SearchResultSummary';
import SearchMedicineMatches from './SearchMedicineMatches';
import { request } from '../services/laravel';
import { distances, pageSizes } from './MedicineSearchSidebar';
import { hasMapCoordinates } from './medicine-map-location';
import { medicinePackFormatters } from './medicine-pack-format';
import './site.css';
import './medicine-results.css';
import './reference-search.css';

const mobileLayout = window.matchMedia('(max-width: 730px)');
const MedicineProfilePanel = lazy(() => import('./MedicineProfilePanel.jsx'));
const MedicineDirectory = lazy(() => import('./MedicineDirectory.jsx'));
const { strengthFor, sizeFor } = medicinePackFormatters(arabic ? 'ar' : 'en');

const defaultFilters = { governorate: '', city: '', radius: 20, inStock: false, open: false, sort: 'recommended' };

function MapLoadFailure({ onUnavailable }) {
    useEffect(onUnavailable, [onUnavailable]);
    return null;
}

const loadSearchMap = () => import('./MedicineSearchMap');
const MedicineSearchMap = lazy(() => loadSearchMap().catch(() => ({ default: MapLoadFailure })));

function SearchMapSkeleton({ label }) {
    return <div className="reference-search-map-skeleton" role="status">
        <span className="sr-only">{label}</span>
        <span className="reference-search-map-skeleton-controls" aria-hidden="true"><i /><i /><i /></span>
        <span className="reference-search-map-skeleton-map" aria-hidden="true"><i /><i /><i /></span>
    </div>;
}

export default function MedicineResults({ startingSearch, busy, quantityFor, onAdd, continuation }) {
    const defaultPageSize = mobileLayout.matches ? 6 : 12;
    const params = new URLSearchParams(window.location.search);
    const { pathname } = useLocation();
    const dedicatedSearch = pathname === '/search' || Boolean(continuation);
    if (continuation) {
        for (const key of ['search', 'medicine_id', 'catalog_item', 'from_pharmacy']) params.delete(key);
    }
    const initialGovernorate = params.get('governorate');
    const initialFilters = {
        governorate: Object.hasOwn(places, initialGovernorate) ? initialGovernorate : '',
        city: (params.get('city') ?? '').slice(0, 100),
        radius: distances.includes(Number(params.get('radius'))) ? Number(params.get('radius')) : defaultFilters.radius,
        inStock: params.get('in_stock') === '1' || (!params.has('in_stock') && params.has('search')),
        sort: params.get('location') === 'none' && params.get('sort') === 'distance' ? 'recommended'
            : ['price', 'distance', 'rating'].includes(params.get('sort')) ? params.get('sort') : 'recommended',
        open: params.get('open_now') === '1',
    };
    if (initialFilters.governorate || initialFilters.city || params.get('radius') === 'all') initialFilters.radius = 'all';
    const prescriptionUrl = '/read-prescription?lang=' + (arabic ? 'ar' : 'en');
    const [input, setInput] = useState(startingSearch);
    const [retry, setRetry] = useState(0);
    const [search, setSearch] = useState(startingSearch);
    const [corrected, setCorrected] = useState(() => Boolean(startingSearch) && params.get('smart_correction') === '1');
    const [profile, setProfile] = useState(() => /^[1-9]\d{0,18}$/.test(params.get('catalog_item') ?? '') ? params.get('catalog_item') : null);
    const [profilePharmacy, setProfilePharmacy] = useState(() => /^[1-9]\d{0,18}$/.test(params.get('from_pharmacy') ?? '') ? params.get('from_pharmacy') : null);
    const [returnProfile, setReturnProfile] = useState(null);
    const [chooseAnotherPack, setChooseAnotherPack] = useState(false);
    const imageOrigin = useRef(null);
    const profileScroll = useRef(0);
    const [medicineId, setMedicineId] = useState(() => {
        const id = params.get('medicine_id');
        return /^[1-9]\d{0,18}$/.test(id ?? '') ? id : null;
    });
    const [searchPin, setSearchPin] = useState(() => dedicatedSearch && params.get('location') !== 'none' ? lastPin() : null);
    const [filters, setFilters] = useState(() => searchPin ? {
        ...initialFilters, radius: 'all', sort: params.has('sort') ? initialFilters.sort : 'distance',
    } : initialFilters);
    const [page, setPage] = useState(1);
    const [mapOpen, setMapOpen] = useState(false);
    const [mapPharmacyId, setMapPharmacyId] = useState(null);
    const [picking, setPicking] = useState(false);
    const [comparing, setComparing] = useState(false);
    const [desktop, setDesktop] = useState(() => matchMedia('(min-width: 731px)').matches);
    const [mapDrawFailed, setMapDrawFailed] = useState(false);
    const [mapData, setMapData] = useState(null);
    const mapHighlight = useRef(null);
    const setHighlight = id => mapHighlight.current?.(id);
    const [matchPage, setMatchPage] = useState(null);
    const [preferredPack, setPreferredPack] = useState(null);
    const controlsRef = useRef(null);
    const resultsBodyRef = useRef(null);
    const resultsListRef = useRef(null);
    const [controlHeight, setControlHeight] = useState(114);
    const [perPage, setPerPage] = useState(() => {
        const size = Number(params.get('per_page'));
        if (size === 9) return 12; // Older search links used nine cards per page.
        return pageSizes.includes(size) ? size : defaultPageSize;
    });
    const [results, setResults] = useState(null);
    const [resultsKey, setResultsKey] = useState(null);
    const [ignoreSavedLocation, setIgnoreSavedLocation] = useState(params.get('location') === 'none');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const searchInput = useRef(null);
    const mapTrigger = useRef(null);
    const resultsReturn = useRef(null);
    const browseMode = !search && !medicineId;
    const browsePharmacies = browseMode && !dedicatedSearch && filters.radius === 'all' && pathname !== '/medicine-directory';
    const directory = browseMode && !dedicatedSearch && !browsePharmacies;
    const awaitingSearch = dedicatedSearch && browseMode;
    const baseQuery = new URLSearchParams({ group_by: 'pharmacy', radius: filters.radius,
        in_stock: filters.inStock ? '1' : '0', open_now: filters.open ? '1' : '0' });
    if (search) baseQuery.set('search', search);
    if (filters.sort !== 'recommended') baseQuery.set('sort', filters.sort);
    if (browsePharmacies) baseQuery.set('browse_pharmacies', '1');
    if (filters.governorate) baseQuery.set('governorate', filters.governorate);
    if (filters.city) baseQuery.set('city', filters.city);
    if (ignoreSavedLocation) baseQuery.set('ignore_saved_location', '1');
    if (searchPin) {
        baseQuery.set('latitude', searchPin.latitude);
        baseQuery.set('longitude', searchPin.longitude);
    }
    // The pack chooser stays available when one medicine narrows the pharmacy list.
    const matchKey = dedicatedSearch && search ? baseQuery.toString() : null;
    const cacheMatches = useCallback(value => setMatchPage({ key: matchKey, value }), [matchKey]);
    const matches = matchKey && matchPage?.key === matchKey ? matchPage.value : null;
    if (medicineId) baseQuery.set('medicine_id', medicineId);
    const mapKey = baseQuery.toString();
    const currentMap = mapData?.key === mapKey ? mapData : null;
    const mapFailed = mapDrawFailed || Boolean(currentMap?.failed);
    const resultsAvailable = resultsKey === mapKey;
    const noResults = resultsAvailable && results?.meta.total === 0;
    const noMapMatches = awaitingSearch || noResults;
    const canShowMap = !awaitingSearch && (!browseMode || browsePharmacies);
    const besideResults = desktop && (picking || canShowMap);
    const mapVisible = besideResults || (mapOpen && (picking || canShowMap));
    const fetchResults = useCallback((query, signal) => {
        if (!continuation) return request('/medicines/search', { query, signal });
        return searchPrescriptionPharmacies({
            ...Object.fromEntries(query),
            items: search === startingSearch ? continuation.items
                : [{ ...continuation.items[0], name: search, strength: '' }],
            exclude_pharmacy_ids: continuation.excluded,
        }, signal);
    }, [continuation, search, startingSearch]);
    const needsMatches = useEffectEvent(() => matchKey && !medicineId && !matches);
    // Read visibility when starting a search. Opening the map later only needs its pins.
    const shouldIncludeMap = useEffectEvent(() => mapVisible && !currentMap);
    const mapPoints = noMapMatches ? undefined : currentMap?.points;
    const pins = useMemo(() => (mapPoints ?? []).filter(hasMapCoordinates).map(pharmacy => ({
        ...pharmacy, profile_url: pharmacyProfileUrl(pharmacy.profile_url, medicineId),
    })), [mapPoints, medicineId]);
    const missingPins = (mapPoints?.length ?? 0) - pins.length;
    const mapUnavailable = useCallback(() => setMapDrawFailed(true), []);
    const emptyStockSearch = !profile && !loading && filters.inStock && medicineId && results?.meta.total === 0;
    const unavailablePack = emptyStockSearch && String(preferredPack?.id) === String(medicineId) ? preferredPack : null;
    const nationwideStockSearch = filters.radius === 'all' && !filters.governorate && !filters.city && !filters.open;

    useEffect(() => {
        if (!emptyStockSearch || unavailablePack) return;
        const controller = new AbortController();
        request('/medicines/catalog/' + medicineId, { signal: controller.signal }).then(({ data }) => {
            if (controller.signal.aborted) return;
            const pack = data.packs.find(item => String(item.id) === String(medicineId));
            if (pack) setPreferredPack({ ...pack, name_ar: data.name_ar, name_en: data.name_en });
        }).catch(() => { /* Keep the regular results message if pack details cannot be loaded. */ });
        return () => controller.abort();
    }, [emptyStockSearch, medicineId, unavailablePack]);

    useEffect(() => {
        if (!profile && window.location.hash === '#medicine-query') searchInput.current?.focus({ preventScroll: true });
    }, [profile]);

    useLayoutEffect(() => {
        if (profile) window.scrollTo({ top: 0, behavior: 'instant' });
    }, [profile]);

    useLayoutEffect(() => {
        const saved = resultsReturn.current;
        if (!saved) return;
        if (mapOpen) {
            mapTrigger.current?.focus({ preventScroll: true });
            mapTrigger.current?.scrollIntoView({ behavior: 'instant', block: 'start' });
            return;
        }
        resultsReturn.current = null;
        const selector = saved.pharmacyId === null ? null
            : `[data-map-pharmacy="${CSS.escape(String(saved.pharmacyId))}"][data-map-part="${saved.part}"]`;
        const trigger = selector ? resultsListRef.current?.querySelector(selector) : null;
        (trigger ?? mapTrigger.current)?.focus({ preventScroll: true });
        window.scrollTo({ top: saved.top, behavior: 'instant' });
    }, [mapOpen]);

    useEffect(() => {
        if (!controlsRef.current || profile) return;
        const resize = new ResizeObserver(([entry]) => setControlHeight(Math.round(entry.target.getBoundingClientRect().height)));
        resize.observe(controlsRef.current);
        return () => resize.disconnect();
    }, [profile]);

    useEffect(() => {
        const body = resultsBodyRef.current;
        const list = resultsListRef.current;
        if (!besideResults || !body || !list) return;
        const resize = new ResizeObserver(() => body.style.setProperty('--reference-list-height', Math.max(160, list.offsetHeight) + 'px'));
        resize.observe(list);
        return () => {
            resize.disconnect();
            body.style.removeProperty('--reference-list-height');
        };
    }, [besideResults, profile]);

    useEffect(() => {
        const viewport = matchMedia('(min-width: 731px)');
        const resize = () => { setDesktop(viewport.matches); if (viewport.matches) setMapOpen(false); };
        viewport.addEventListener('change', resize);
        return () => viewport.removeEventListener('change', resize);
    }, []);

    useEffect(() => {
        if (profile || directory || !mapVisible || (!awaitingSearch && !resultsAvailable)) return;
        loadSearchMap().catch(() => {});
        import('../components/auth/customerTourPainter').then(({ loadTourGeometry }) => loadTourGeometry()).catch(() => {});
    }, [profile, directory, awaitingSearch, resultsAvailable, mapVisible]);

    useEffect(() => {
        setMapDrawFailed(false);
    }, [mapKey, mapVisible]);

    useEffect(() => {
        if (profile || directory || !mapVisible || !resultsAvailable || noMapMatches || mapData?.key === mapKey) return;
        const controller = new AbortController();
        const query = new URLSearchParams(mapKey);
        query.set('map_only', '1');
        fetchResults(query, controller.signal).then(({ map_points }) => {
            if (!controller.signal.aborted) setMapData({ key: mapKey, points: map_points });
        }).catch(() => {
            if (!controller.signal.aborted) setMapData({ key: mapKey, failed: true });
        });
        return () => controller.abort();
    }, [profile, directory, mapVisible, resultsAvailable, noMapMatches, mapKey, mapData]);

    useEffect(() => {
        // Back can change the address before the next route finishes loading.
        if (profile || directory || window.location.pathname !== pathname) return;
        if (awaitingSearch) {
            setResults(null);
            setResultsKey(null);
            setLoading(false);
            setError('');
            return;
        }
        const controller = new AbortController();
        const query = new URLSearchParams(mapKey);
        query.set('page', page);
        query.set('per_page', perPage);
        if (shouldIncludeMap()) query.set('include_map', '1');
        if (needsMatches()) query.set('matches', 'include');
        const url = new URL(window.location.href);
        for (const name of ['search', 'medicine_id', 'radius', 'governorate', 'city', 'insurer_id', 'no_insurance', 'in_stock', 'open_now', 'sort']) {
            const value = continuation && ['search', 'medicine_id'].includes(name) ? null : query.get(name);
            if (value === null) url.searchParams.delete(name);
            else url.searchParams.set(name, value);
        }
        if (ignoreSavedLocation && !searchPin) url.searchParams.set('location', 'none');
        else url.searchParams.delete('location');
        if (corrected) url.searchParams.set('smart_correction', '1');
        else url.searchParams.delete('smart_correction');
        url.searchParams.delete('catalog_view');
        url.searchParams.set('per_page', perPage);
        if (!continuation || params.has('per_page') || perPage !== defaultPageSize ||
            ignoreSavedLocation || Object.keys(defaultFilters).some(key => filters[key] !== defaultFilters[key])) {
            window.history.replaceState(window.history.state, '', url);
        }
        setLoading(true);
        setError('');
        fetchResults(query, controller.signal).catch(error => {
            if (controller.signal.aborted || !query.has('include_map') || !(error.status >= 500)) throw error;
            // A map error should still leave the list usable.
            query.delete('include_map');
            return fetchResults(query, controller.signal);
        }).then(response => {
            if (controller.signal.aborted) return;

            if (page > response.meta.last_page) {
                setPage(response.meta.last_page);
                return;
            }
            if (Array.isArray(response.map_points)) {
                setMapData({ key: mapKey, points: response.map_points });
            }
            if (response.matches) setMatchPage({ key: matchKey, value: response.matches });
            setResults(response);
            setResultsKey(mapKey);
        }).catch(exception => {
            if (controller.signal.aborted) return;
            setResults(null);
            setResultsKey(null);
            setError(exception.message);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [pathname, profile, directory, awaitingSearch, search, medicineId, matchKey, mapKey, page, perPage, ignoreSavedLocation, corrected, retry]);

    useLiveStock(!profile && !directory && !awaitingSearch && !loading && resultsAvailable && !!results,
        JSON.stringify([mapKey, page, perPage, mapVisible]), signal => {
            const query = new URLSearchParams(mapKey);
            query.set('page', page);
            query.set('per_page', perPage);
            if (mapVisible) query.set('include_map', '1');
            return fetchResults(query, signal);
        }, response => {
            if (page > response.meta.last_page) return setPage(response.meta.last_page);
            if (Array.isArray(response.map_points) && JSON.stringify(response.map_points) !== JSON.stringify(currentMap?.points)) {
                setMapData({ key: mapKey, points: response.map_points });
            }
            if (JSON.stringify(results) !== JSON.stringify(response)) setResults(response);
        });

    function updateFilters(change) {
        if (change.inStock === false || (change.sort && change.sort !== 'price')) setComparing(false);
        setPage(1);
        setFilters(current => ({ ...current, ...change }));
    }

    function changePageSize(size) {
        setPage(1);
        setPerPage(size);
    }

    function submitSearch(event, query = input) {
        event?.preventDefault();
        const term = query.trim();
        if (continuation && term === search) setRetry(value => value + 1);
        if (term && browseMode) updateFilters({ inStock: true });
        showSearch(term);
    }

    function submitSmartSearch(term) {

        if (browseMode) updateFilters({ inStock: true });
        showSearch(term, null, true);
    }

    function showSearch(term, id = null, wasCorrected = false) {
        if (dedicatedSearch) window.scrollTo({ top: 0, behavior: 'instant' });
        setReturnProfile(null);
        setCorrected(wasCorrected);
        if (term !== search) setMatchPage(null);
        setPicking(false);
        setPreferredPack(null);
        setHighlight(null);
        setMapPharmacyId(null);
        resultsReturn.current = null;
        setMapOpen(false);
        setInput(term);
        setPage(1);
        setSearch(term);
        setMedicineId(id);
    }

    function changeSearchLocation(mode, pin = null) {
        if (dedicatedSearch) rememberPin(pin);
        setSearchPin(pin);
        setIgnoreSavedLocation(mode !== 'saved');
        if (mode === 'clear') {
            updateFilters({ sort: filters.sort === 'distance' ? 'recommended' : filters.sort });
        } else {
            updateFilters({ radius: 'all', sort: 'distance' });
        }
    }

    function resetFilters() {
        updateFilters({ ...defaultFilters, inStock: !continuation && !browseMode });
        changePageSize(defaultPageSize);
        if (dedicatedSearch) rememberPin(null);
        setSearchPin(null);
        setIgnoreSavedLocation(true);
    }

    function openMobileMap(pharmacyId = null, part = 'image') {
        if (mapData?.failed) setMapData(null);
        resultsReturn.current = { top: window.scrollY, pharmacyId, part };
        setMapPharmacyId(pharmacyId);
        setMapOpen(true);
    }

    function closeMap() {
        setPicking(false);
        setMapPharmacyId(null);
        setMapOpen(false);
    }

    function pickLocation() {
        setPicking(true);
        setMapPharmacyId(null);
        if (!desktop && !mapOpen) openMobileMap();
    }

    function chooseMapCenter(pin) {
        changeSearchLocation('temporary', pin);
        closeMap();
    }

    const scope = results?.meta.scope;

    const showPharmacyList = !mapOpen || !mapVisible;
    function showProfile(id, pharmacyId = null, choosePack = false) {
        const url = new URL(location.href);
        if (id) {
            profileScroll.current = window.scrollY;
            url.searchParams.set('catalog_item', id);
        } else url.searchParams.delete('catalog_item');
        if (pharmacyId) url.searchParams.set('from_pharmacy', pharmacyId);
        else url.searchParams.delete('from_pharmacy');
        history.replaceState(history.state, '', url);
        setProfile(id);
        setProfilePharmacy(pharmacyId);
        setChooseAnotherPack(choosePack);
    }

    function showPackAvailability(pack, term) {
        showProfile(null);
        setFilters({ ...defaultFilters, radius: 'all', inStock: !continuation });
        setResults(null);
        showSearch(term, String(pack.id));
        setPreferredPack(pack);
        setReturnProfile({ id: pack.id, pharmacy: profilePharmacy });
        window.scrollTo({ top: 0, behavior: 'instant' });
    }
    function pickMatch(pack) {
        setPreferredPack(pack);
        setMedicineId(pack ? String(pack.id) : null);
        setPage(1);
        setHighlight(null);
        setMapPharmacyId(null);
    }

    const refreshing = dedicatedSearch && !resultsAvailable && !error;
    const compactGrid = useMobileLayout();
    const gridRef = useRef(null);
    useCardMotion(gridRef, results);
    useLayoutEffect(() => {
        const grid = gridRef.current;
        if (compactGrid || !grid || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver(entries => {
            for (const entry of entries) {
                const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.offsetHeight;
                entry.target.style.setProperty('--offer-height', Math.ceil(height));
            }
            grid.classList.add('is-measured');
        });
        for (const card of grid.children) observer.observe(card, { box: 'border-box' });
        return () => {
            observer.disconnect();
            grid.classList.remove('is-measured');
        };
    }, [results, refreshing, profile, directory, compactGrid]);

    const medicines = new Map();
    if (preferredPack) medicines.set(String(preferredPack.id), preferredPack);
    const visiblePharmacies = refreshing ? [] : (results?.data ?? []);
    function reservationActions(pharmacy) {
        if (!continuation) return { quantityFor, onAdd };
        const items = pharmacy.prescription_items;
        const [item] = items;
        if (items.length === 1 && !pharmacy.partial && !item.strength_mismatch && !item.suggested_name) {
            return {
                quantityFor: () => 0,
                onAdd: (_, name, id) => {
                    const listing = item.packages.find(pack => pack.id === id);
                    if (listing) continuation.onChoose([{ listing, quantity: item.quantity }], []);
                },
            };
        }
        return {
            renderPackages: close => <PharmacyMatch compact arabic={arabic}
                match={{ pharmacy, items }} partial={pharmacy.partial}
                onChoose={(lines, remaining) => { close(); continuation.onChoose(lines, remaining); }} />,
        };
    }
    for (const pharmacy of visiblePharmacies) {
        for (const listing of pharmacy.listings ?? []) medicines.set(String(listing.medicine.id), listing.medicine);
    }
    if (profile) return <Suspense fallback={<Skeleton variant="detail" label={words.loading} />}>
        <div className="medicine-profile-page">
            <MedicineProfilePanel imageOrigin={imageOrigin} key={profile} id={profile} language={arabic ? 'ar' : 'en'} choosePack={chooseAnotherPack}
                pharmacyUrl={profilePharmacy ? `/pharmacies/${profilePharmacy}?lang=${arabic ? 'ar' : 'en'}` : null}
                onBack={() => {
                    showProfile(null);
                    if (browseMode && !browsePharmacies) {
                        requestAnimationFrame(() => window.scrollTo({ top: profileScroll.current, behavior: 'instant' }));
                        return;
                    }
                    setFilters(defaultFilters);
                    setResults(null);
                    showSearch('');
                }} onSelect={showPackAvailability} />
        </div>
        <CustomerHomeFooter language={arabic ? 'ar' : 'en'} searchTarget={'/search?lang=' + (arabic ? 'ar' : 'en') + '#medicine-query'} />
    </Suspense>;
    if (directory) return <Suspense fallback={<Skeleton variant="detail" label={words.loading} />}>
        <MedicineDirectory language={arabic ? 'ar' : 'en'} prescriptionUrl={prescriptionUrl}
            onOpenMedicine={(id, rect) => {
                imageOrigin.current = rect ? { rect, id, at: performance.now() } : null;
                showProfile(id);
            }} />
    </Suspense>;
    const hasArea = Boolean(filters.governorate || filters.city);
    const expandSearch = noResults && (hasArea || filters.open) && <div className="search-expand-options">
        {hasArea && <button type="button" onClick={() => updateFilters({ governorate: '', city: '', radius: 'all' })}>
            {arabic ? 'البحث في كل الأردن' : 'Search all of Jordan'}
        </button>}
        {filters.open && <button type="button" onClick={() => updateFilters({ open: false })}>
            {arabic ? 'عرض الصيدليات المغلقة أيضًا' : 'Include closed pharmacies'}
        </button>}
    </div>;

    const resultsMap = mapFailed || error ? <Notice error>{words.mapUnavailable}</Notice> : <>
        <SearchMapSkeleton label={words.mapLoading} />
        {(mapPoints || noMapMatches || (refreshing && results)) && <Suspense fallback={null}>
            <MedicineSearchMap referenceMode pharmacies={pins} words={words} localizedName={localizedName}
                onUnavailable={mapUnavailable} highlightRef={mapHighlight}
                focusedPharmacyId={mapOpen ? mapPharmacyId : null}
                preferNearest={filters.radius !== 'all' && mapPharmacyId === null && Boolean(results?.meta.location?.source) && ['recommended', 'distance'].includes(filters.sort)}
                governorate={filters.governorate} city={filters.city}
                {...{ picking, searchPin }} onChoosePoint={chooseMapCenter} onCancelPoint={closeMap} />
            {!pins.length && !picking && !refreshing && (!noResults || !desktop) && <p className="reference-search-map-message" role="status">{missingPins ? words.unmapped(missingPins) : words.noMapPoints}</p>}
        </Suspense>}
    </>;

    return <><section className="medicine-results reference-search-results" aria-labelledby="medicine-results-title"
        data-dedicated-search={dedicatedSearch || undefined}
        data-empty={dedicatedSearch && !mapVisible && (awaitingSearch || noResults)}
        style={{ '--reference-search-height': controlHeight + 'px' }}
        onKeyDown={event => { if ((mapOpen || picking) && event.key === 'Escape' && !event.target.closest('dialog')) closeMap(); }}>
        <div className="reference-search-band" ref={controlsRef}>
            <h1 className="sr-only" id="medicine-results-title">{words.title}</h1>
            <MedicineSearchControls continuation={Boolean(continuation)} {...{ words, arabic, input, setInput, submitSearch, submitSmartSearch, searchInput, prescriptionUrl, filters, results,
                updateFilters, searchPin, changeSearchLocation }} canSort={!browseMode} reset={resetFilters}
                compareEnabled={dedicatedSearch && !continuation} {...{ comparing, setComparing }}
                onPickOnMap={mapFailed ? undefined : pickLocation} />
            {error && <Notice error>{error}</Notice>}
        </div>
        <div ref={resultsBodyRef} className={`reference-search-body${besideResults ? ' has-map' : ''}`}>
            {!desktop && (mapVisible || canShowMap) && <button type="button" className="reference-mobile-map-toggle"
                ref={mapTrigger} aria-expanded={mapOpen} onClick={mapOpen ? closeMap : () => openMobileMap()}>
                {mapOpen ? words.backToResults : words.showMap}
            </button>}
            {awaitingSearch && showPharmacyList && <div className="reference-search-empty">
                <RecentViews language={arabic ? 'ar' : 'en'} />
                <h2>{arabic ? 'ابحث عن دوائك' : 'Find your medicine'}</h2>
                <p>{arabic ? 'أدخل اسم الدواء أو المادة الفعّالة للعثور على الصيدليات.' : 'Enter a medicine or active ingredient to find pharmacies.'}</p>
            </div>}
            {!awaitingSearch && showPharmacyList && <div ref={resultsListRef} className="medicine-result-list reference-search-list" aria-busy={loading}>
                {returnProfile && !unavailablePack && <button type="button" className="reference-mobile-map-toggle" onClick={() => showProfile(returnProfile.id, returnProfile.pharmacy)}>
                    {arabic ? 'العودة إلى تفاصيل الدواء' : 'Back to medicine details'}
                </button>}
                {corrected && <p role="status" className="medicine-smart-correction">
                    {words.didYouMean} <strong><bdi>{search}</bdi></strong>{words.questionMark}
                </p>}
                {matches?.total > 1 ? <SearchMedicineMatches fetchResults={fetchResults} key={matchKey} queryKey={matchKey} matches={matches}
                    arabic={arabic} selectedId={medicineId} onPick={pickMatch}
                    desktop={desktop} preferredPack={preferredPack} onLoaded={cacheMatches} />
                    : !browseMode && <SearchResultSummary {...{ medicines, arabic }} selectedId={medicineId}
                        onPick={id => pickMatch(medicines.get(String(id)) ?? null)}
                        onReset={dedicatedSearch && medicineId && search ? () => pickMatch(null) : null} />}
                <div className="reference-results-title">
                    <h2 id="medicine-catalog-title">{arabic ? 'الصيدليات' : 'Pharmacies'}</h2>
                    {results && !refreshing && <span className="reference-result-count" role="status">{new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO').format(results.meta.total)} {arabic ? 'نتيجة' : (results.meta.total === 1 ? 'result' : 'results')}</span>}
                </div>
                {dedicatedSearch && !continuation && <QuickSearchOptions
                    {...{ filters, updateFilters, medicineId, matches, page, comparing, setComparing, desktop }}
                    pharmacies={visiblePharmacies} loading={refreshing || loading}
                    hasLocation={Boolean(searchPin || results?.meta.location?.source)}
                    pickLocation={pickLocation} />}
                {refreshing || (loading && !results) ? <div className={refreshing ? 'search-list-loading' : undefined}><div className="reference-pharmacy-grid offer-placeholders"><Skeleton variant="product" count={4} label={words.loading} /></div></div> : results && <>
                    {['expanded', 'country'].includes(scope) && <p className="medicine-meta" role="status">{words[scope]}</p>}
                    {unavailablePack && <div className="reference-pack-empty">
                        <p role="status">{arabic ? 'لا توجد صيدليات توفّر هذه العبوة ' : 'No pharmacies have this pack '}
                            {nationwideStockSearch ? (arabic ? 'حاليًا.' : 'in stock right now.')
                                : (arabic ? 'ضمن الفلاتر الحالية.' : 'in stock with the current filters.')}
                            <strong><bdi>{localizedName(unavailablePack)}</bdi> · <bdi>{strengthFor(unavailablePack) || '—'}</bdi>
                                {' · '}<bdi>{sizeFor(unavailablePack) || '—'}</bdi></strong></p>
                        <button type="button" className="reference-mobile-map-toggle"
                            onClick={() => showProfile(medicineId, returnProfile?.pharmacy, true)}>
                            {arabic ? 'اختيار عبوة أخرى' : 'Choose another pack'}
                        </button>
                    </div>}
                    {unavailablePack && expandSearch}
                    {!results.data.length && !unavailablePack && <div className="reference-search-empty" role="status">
                        <h3>{words.emptyTitle}</h3>
                        {!continuation && search && !medicineId && !expandSearch && <SearchSuggestions key={search} search={search} onSelect={showSearch} />}
                        {filters.inStock && <button className="mw-context-action" type="button" onClick={() => updateFilters({ inStock: false })}>
                            {arabic ? 'عرض غير المتوفر أيضًا' : 'Include out-of-stock items'}
                        </button>}
                        <p>{browsePharmacies || expandSearch ? words.noPharmacies : words.empty}</p>
                        {expandSearch || (search && !corrected && <p>{words.emptyHelp}</p>)}
                        <a href={'/medicine-directory?lang=' + (arabic ? 'ar' : 'en')}>{words.catalog}</a>
                    </div>}
                    <div className="reference-pharmacy-grid" ref={gridRef}>
                        {visiblePharmacies.map(pharmacy => <PharmacyCard dedicatedSearch={dedicatedSearch} key={pharmacy.id} pharmacy={pharmacy} busy={busy}
                            {...reservationActions(pharmacy)}
                            onOpenMap={!desktop && !mapFailed && hasMapCoordinates(pharmacy) ? openMobileMap : undefined}
                            onHighlight={id => { if (desktop && matchMedia('(hover: hover)').matches) setHighlight(id); }} />)}
                    </div>
                </>}
                {!refreshing && results?.meta.total > perPage && <ResultsPagination key={results.meta.current_page + ':' + results.meta.last_page}
                    current={results.meta.current_page} last={results.meta.last_page} loading={loading} onPage={setPage}
                    perPage={perPage} onPageSize={changePageSize} />}
            </div>}
            {mapVisible && <aside className="reference-search-map-frame" data-no-results={noResults || undefined} aria-label={words.mapLabel}>
                {resultsMap}
            </aside>}
        </div>
    </section><CustomerHomeFooter language={arabic ? 'ar' : 'en'} searchTarget="#medicine-query" /></>;
}
