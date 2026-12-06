import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Field, Icon, Notice } from '../admin/ui';
import { request } from '../services/laravel';
import { getCustomerAddress, removeCustomerAddress, saveCustomerAddress } from '../services/customerAddress';

const LocationPicker = lazy(() => import('../admin/JordanMap').then(module => ({ default: module.LocationPicker })));
const arabic = document.documentElement.lang === 'ar';
const copy = arabic ? {
    trigger: 'عنوان البحث', title: 'احفظ عنوان البحث القريب', city: 'المدينة', street: 'الشارع', building: 'المبنى',
    save: 'حفظ العنوان', close: 'إغلاق', loading: 'جارٍ التحميل…', missing: 'حدّد موقعك على الخريطة.',
    legend: 'الموقع على الخريطة', map: 'حدّد موقع عنوانك على الخريطة',
    center: 'استخدم مركز الخريطة', placed: 'تم تحديد الموقع.', empty: 'اضغط على الخريطة أو استخدم مركزها لتحديد الموقع.',
    device: 'استخدم موقع الجهاز', locating: 'جارٍ تحديد الموقع…',
    locationUnavailable: 'تعذّر استخدام موقع الجهاز. يمكنك تحديد الموقع يدويًا على الخريطة.',
} : {
    trigger: 'Search address', title: 'Save an address for nearby search', city: 'City', street: 'Street', building: 'Building',
    save: 'Save address', close: 'Close', loading: 'Loading…', missing: 'Select your location on the map.',
    legend: 'Map location', map: 'Select your address on the map',
    center: 'Use map center', placed: 'Location pinned.', empty: 'Click the map or use its center to place a pin.',
    device: 'Use device location', locating: 'Finding your location…',
    locationUnavailable: 'Device location is unavailable. You can place a pin on the map.',
};

const placesCopy = arabic ? {
    title: 'اختر موقعًا', search: 'ابحث عن مدينة أو مكان', matches: 'الأماكن المطابقة',
    use: 'استخدم هذا الموقع', clear: 'إزالة دبوس البحث',
    empty: 'لا توجد أماكن مطابقة. جرّب اسمًا آخر أو ضع دبوسًا على الخريطة.',
    unavailable: 'البحث في الخريطة غير متاح مؤقتًا. يمكنك وضع دبوس يدويًا.',
    source: 'يُرسل نص البحث أثناء الكتابة إلى Photon للبحث في OpenStreetMap.',
} : {
    title: 'Choose a location', search: 'Search for a city or place', matches: 'Matching places',
    use: 'Use this location', clear: 'Clear search pin',
    empty: 'No matching places. Try a different name or drop a pin on the map.',
    unavailable: 'Map search is temporarily unavailable. You can still drop a pin.',
    source: 'Photon searches OpenStreetMap as you type.',
};

export default function CustomerSearchAddress({ onSaved, manage = false, searchPin, onPinChange }) {
    const dialog = useRef(null);
    const titleId = useId();
    const resultsId = useId();
    const trigger = useRef(null);
    const locationRequest = useRef(0);
    const temporary = Boolean(onPinChange);
    const [placeText, setPlaceText] = useState('');
    const [placeQuery, setPlaceQuery] = useState('');
    const [places, setPlaces] = useState(null);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [highlighted, setHighlighted] = useState(-1);
    const [center, setCenter] = useState(null);
    const [address, setAddress] = useState(null);
    const [coordinates, setCoordinates] = useState(null);
    const [active, setActive] = useState(false);
    const [busy, setBusy] = useState(false);
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState('');
    const [removing, setRemoving] = useState(false);
    const suggestionsOpen = showSuggestions && Boolean(places?.length);
    const searchMessage = searching ? copy.loading : searchError || (places?.length === 0 ? placesCopy.empty : '');

    useEffect(() => {
        if (!active || placeQuery.length < 2) return;

        const pending = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const { data, map_available } = await request('/places/search', {
                    query: { q: placeQuery, lang: arabic ? 'ar' : 'en' }, signal: pending.signal,
                });
                if (pending.signal.aborted) return;
                setPlaces(data);
                if (!map_available) setSearchError(placesCopy.unavailable);
            } catch {
                if (!pending.signal.aborted) setSearchError(placesCopy.unavailable);
            } finally {
                if (!pending.signal.aborted) setSearching(false);
            }
        }, 450);

        return () => {
            window.clearTimeout(timer);
            pending.abort();
        };
    }, [active, placeQuery]);

    useEffect(() => {
        if (!suggestionsOpen || highlighted < 0) return;
        document.getElementById(resultsId + '-' + highlighted)?.scrollIntoView({ block: 'nearest' });
    }, [suggestionsOpen, highlighted, resultsId]);

    async function open() {
        setError('');
        setCenter(null);
        dialog.current.showModal();
        if (temporary) {
            setCoordinates(searchPin);
            setActive(true);
            return;
        }
        setBusy(true);
        try {
            const { data } = await getCustomerAddress();
            if (!dialog.current?.open) return;
            setAddress(data);
            setCoordinates(data && { latitude: data.latitude, longitude: data.longitude });
            setActive(true);
        } catch (exception) {
            if (dialog.current?.open) setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    async function save(event) {
        event.preventDefault();
        if (!coordinates) {
            setError(copy.missing);
            return;
        }
        if (temporary) {
            onPinChange(coordinates);
            dialog.current.close();
            return;
        }

        const fields = new FormData(event.currentTarget);
        setBusy(true);
        setError('');
        try {
            const { data } = await saveCustomerAddress({
                city: fields.get('city').trim(), street: fields.get('street').trim(), building: fields.get('building').trim(), ...coordinates,
            });
            onSaved(data);
            dialog.current.close();
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    async function remove() {
        setBusy(true);
        setError('');
        try {
            await removeCustomerAddress();
            onSaved(null);
            dialog.current.close();
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    function placePin(position) {
        locationRequest.current++;
        setLocating(false);
        setError('');
        setCoordinates(position);
    }

    function queuePlaceSearch(value) {
        const q = value.trim();
        setShowSuggestions(true);
        if (q === placeQuery) return;
        setPlaceQuery(q);
        setSearching(q.length >= 2);
        setPlaces(null);
        setSearchError('');
        setHighlighted(-1);
    }

    function resetPlaceSearch() {
        setPlaceQuery('');
        setPlaces(null);
        setSearching(false);
        setSearchError('');
        setHighlighted(-1);
        setShowSuggestions(false);
    }

    function selectPlace(place) {
        placePin({ latitude: place.latitude, longitude: place.longitude });
        setCenter([place.latitude, place.longitude]);
        setPlaceText(place.label);
        resetPlaceSearch();
    }

    function handlePlaceKeys(event) {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape' && showSuggestions && (suggestionsOpen || searchMessage)) {
            event.preventDefault();
            event.stopPropagation();
            setShowSuggestions(false);
            setHighlighted(-1);
        } else if (places?.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setShowSuggestions(true);
            setHighlighted(index => event.key === 'ArrowDown'
                ? (index + 1) % places.length
                : (index <= 0 ? places.length - 1 : index - 1));
        } else if (event.key === 'Enter' && suggestionsOpen) {
            event.preventDefault();
            selectPlace(places[Math.max(0, highlighted)]);
        }
    }

    function locate() {
        if (!window.isSecureContext || !navigator.geolocation) {
            setError(copy.locationUnavailable);
            return;
        }
        const requestId = ++locationRequest.current;
        setLocating(true);
        setError('');
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            if (requestId !== locationRequest.current) return;
            placePin({ latitude: coords.latitude, longitude: coords.longitude });
            setCenter([coords.latitude, coords.longitude]);
        }, () => {
            if (requestId !== locationRequest.current) return;
            setLocating(false);
            setError(copy.locationUnavailable);
        }, { maximumAge: 60000, timeout: 10000 });
    }

    return <div className="medicine-address">
        <button ref={trigger} type="button" className="button secondary" disabled={busy} aria-haspopup="dialog"
            onClick={open}><Icon name="location" />{temporary ? placesCopy.title : manage ? 'Manage address' : copy.trigger}</button>
        {temporary && searchPin && <button type="button" className="text-button" onClick={() => onPinChange(null)}>
            {placesCopy.clear}
        </button>}
        <dialog ref={dialog} className="medicine-address-dialog" aria-labelledby={titleId}
            onClose={() => {
                locationRequest.current++;
                resetPlaceSearch();
                setPlaceText('');
                setLocating(false);
                setActive(false);
                setRemoving(false);
                trigger.current?.focus();
            }}>
            <div className="medicine-filter-heading">
                <h2 id={titleId}>{temporary ? placesCopy.title : copy.title}</h2>
                <button type="button" className="medicine-icon" aria-label={copy.close}
                    onClick={() => dialog.current.close()}><Icon name="close" /></button>
            </div>
            <Notice error>{error}</Notice>
            {busy && !active && <p role="status">{copy.loading}</p>}
            {active && <>
                <div className="medicine-place-search">
                    <Field label={placesCopy.search}>
                        <input name="place" type="search" role="combobox" aria-autocomplete="list"
                            aria-expanded={suggestionsOpen} aria-controls={suggestionsOpen ? resultsId : undefined}
                            aria-activedescendant={suggestionsOpen && highlighted >= 0 ? resultsId + '-' + highlighted : undefined}
                            autoComplete="off" maxLength={100} value={placeText}
                            onFocus={() => setShowSuggestions(true)}
                            onBlur={() => { setShowSuggestions(false); setHighlighted(-1); }}
                            onChange={event => {
                                const value = event.target.value;
                                setPlaceText(value);
                                if (!event.nativeEvent.isComposing) queuePlaceSearch(value);
                            }}
                            onCompositionStart={resetPlaceSearch}
                            onCompositionEnd={event => queuePlaceSearch(event.currentTarget.value)}
                            onKeyDown={handlePlaceKeys} />
                    </Field>
                    {suggestionsOpen && <ul id={resultsId} className="medicine-place-results"
                        aria-label={placesCopy.matches} role="listbox">
                        {places.map((place, index) => {
                            const [name, ...area] = place.label.split(', ');
                            return <li key={place.label} id={resultsId + '-' + index} role="option"
                                aria-selected={highlighted === index} onMouseDown={event => event.preventDefault()}
                                onClick={() => selectPlace(place)}>
                                <span className="medicine-place-result-pin"><Icon name="location" /></span>
                                <span className="medicine-place-result-label">
                                    <strong dir="auto">{name}</strong>
                                    {area.length > 0 && <small dir="auto">{area.join(arabic ? '، ' : ', ')}</small>}
                                </span>
                            </li>;
                        })}
                    </ul>}
                </div>
                {showSuggestions && searchMessage && <p className="medicine-place-status" role="status">{searchMessage}</p>}
                <p className="medicine-place-source"><a href="https://www.openstreetmap.org/copyright" target="_blank"
                    rel="noopener noreferrer">{placesCopy.source}</a></p>
            </>}
            {active && <form onSubmit={save}>
                {!temporary && ['city', 'street', 'building'].map(field => <Field key={field} label={copy[field]}>
                    <input name={field} maxLength={field === 'street' ? 150 : 100} defaultValue={address?.[field]} required />
                </Field>)}
                <button type="button" className="button secondary" disabled={locating} onClick={locate}>
                    <Icon name="location" />{locating ? copy.locating : copy.device}
                </button>
                <Suspense fallback={<p role="status">{copy.loading}</p>}>
                    <LocationPicker coordinates={coordinates} center={center} onChange={placePin} labels={copy} />
                </Suspense>
                <button className="button primary" disabled={busy || (temporary && !coordinates)}>{temporary ? placesCopy.use : copy.save}</button>
            </form>}
            {manage && active && address && (removing ? <div className="customer-reservation-links">
                <button className="button secondary" type="button" disabled={busy} onClick={() => setRemoving(false)}>Keep address</button>
                <button className="button secondary" type="button" disabled={busy} onClick={remove}>Confirm removal</button>
            </div> : <button className="button secondary" type="button" disabled={busy}
                onClick={() => setRemoving(true)}>Remove address</button>)}
        </dialog>
    </div>;
}
