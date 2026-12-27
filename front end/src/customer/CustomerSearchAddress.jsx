import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { laravelSettings } from '../services/laravel.js';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { Field, Icon, Notice, TablePopover } from '../admin/ui';
import { request } from '../services/laravel';
import { getCustomerAddress, removeCustomerAddress, saveCustomerAddress } from '../services/customerAddress';
import { mapFieldUpdates, useMapAddress } from '../hooks/mapAddress';

const LocationPicker = lazy(() => import('../admin/JordanMap').then(module => ({ default: module.LocationPicker })));
const arabic = laravelSettings.language === 'ar';
const copy = arabic ? {
    useSaved: 'استخدم الموقع المحفوظ', clearLocation: 'مسح موقع البحث', searchLocation: 'موقع البحث',
    temporaryLocation: 'موقع هذا البحث', nationwide: 'كل الأردن',
    trigger: 'عنوان البحث', title: 'احفظ عنوان البحث القريب', city: 'المدينة', street: 'الشارع', building: 'المبنى',
    save: 'حفظ العنوان', close: 'إغلاق', loading: 'جارٍ التحميل…', missing: 'حدّد موقعك على الخريطة.',
    legend: 'الموقع على الخريطة', map: 'حدّد موقع عنوانك على الخريطة',
    center: 'استخدم مركز الخريطة', placed: 'تم تحديد الموقع.', empty: 'اضغط على الخريطة أو استخدم مركزها لتحديد الموقع.',
    addSaved: 'إضافة موقع', editSaved: 'تغيير الموقع', removeSaved: 'إزالة الموقع', locationOptions: 'خيارات الموقع',
    removeTitle: 'إزالة الموقع المحفوظ؟', removeHelp: 'يمكنك اختيار موقع لبحث معيّن.',
    manage: 'إدارة العنوان', keep: 'الاحتفاظ بالعنوان', confirmRemoval: 'تأكيد الإزالة', remove: 'إزالة العنوان',
    device: 'استخدم موقع الجهاز', locating: 'جارٍ تحديد الموقع…',
    locationUnavailable: 'تعذّر استخدام موقع الجهاز. يمكنك تحديد الموقع يدويًا على الخريطة.',
    addressLoading: 'جارٍ البحث عن تفاصيل العنوان…', addressMissing: 'لم تُعثر على تفاصيل عنوان لهذا الموقع.',
    addressUnavailable: 'البحث عن تفاصيل العنوان غير متاح الآن.',
} : {
    useSaved: 'Use saved location', clearLocation: 'Clear search location', searchLocation: 'Search location',
    temporaryLocation: 'Location for this search', nationwide: 'All Jordan',
    trigger: 'Search address', title: 'Save an address for nearby search', city: 'City', street: 'Street', building: 'Building',
    save: 'Save address', close: 'Close', loading: 'Loading…', missing: 'Select your location on the map.',
    legend: 'Map location', map: 'Select your address on the map',
    center: 'Use map center', placed: 'Location pinned.', empty: 'Click the map or use its center to place a pin.',
    addSaved: 'Add location', editSaved: 'Change location', removeSaved: 'Remove location', locationOptions: 'Location options',
    removeTitle: 'Remove saved location?', removeHelp: 'You can still use a location for an individual search.',
    manage: 'Manage address', keep: 'Keep address', confirmRemoval: 'Confirm removal', remove: 'Remove address',
    device: 'Use device location', locating: 'Finding your location…',
    locationUnavailable: 'Device location is unavailable. You can place a pin on the map.',
    addressLoading: 'Looking up the address…', addressMissing: 'No address details were found for this pin.',
    addressUnavailable: 'Address lookup is unavailable right now.',
};

const placesCopy = arabic ? {
    title: 'اختر موقعًا', search: 'ابحث عن مدينة أو مكان', matches: 'الأماكن المطابقة',
    use: 'استخدم هذا الموقع', clear: 'إزالة دبوس البحث',
    empty: 'لا توجد أماكن مطابقة. جرّب اسمًا آخر أو ضع دبوسًا على الخريطة.',
    unavailable: 'البحث في الخريطة غير متاح مؤقتًا. يمكنك وضع دبوس يدويًا.',
    source: 'يستخدم Photon نص البحث وموقع الدبوس المختار للبحث في OpenStreetMap.',
} : {
    title: 'Choose a location', search: 'Search for a city or place', matches: 'Matching places',
    use: 'Use this location', clear: 'Clear search pin',
    empty: 'No matching places. Try a different name or drop a pin on the map.',
    unavailable: 'Map search is temporarily unavailable. You can still drop a pin.',
    source: 'Photon looks up search text and selected pins in OpenStreetMap.',
};

export default function CustomerSearchAddress({ onSaved, manage = false, compact = false, onPickOnMap, searchPin, onPinChange, location, onUseSaved, savedAddress }) {
    const dialog = useRef(null);
    const titleId = useId();
    const resultsId = useId();
    const trigger = useRef(null);
    const locationRequest = useRef(0);
    const retryPosition = useRef(false);
    const addressForm = useRef(null);
    const revision = useRef(null);
    const autoFields = useRef({});
    const mapAddress = useMapAddress();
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
    const [pinAddress, setPinAddress] = useState('');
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

    function addressError(exception) {
        if (exception.status === 409) return arabic
            ? 'تغيّر العنوان. أغلق النافذة وافتحها مجددًا لمراجعة العنوان الحالي.'
            : 'The address changed. Reopen this window to review the current address.';
        if (exception.status === 422) return arabic
            ? 'راجع المدينة والشارع والمبنى والموقع على الخريطة.'
            : 'Check the city, street, building and map location.';
        if (!exception.status) return arabic
            ? 'تعذّر الاتصال. تحقق من اتصالك ثم حاول مجددًا.'
            : 'Connection failed. Check your connection and try again.';
        return exception.message;
    }

    async function open(removeRequested = false) {
        setRemoving(removeRequested);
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
            const { data, revision: currentRevision } = await getCustomerAddress();
            if (!dialog.current?.open) return;
            revision.current = currentRevision;
            setAddress(data);
            setCoordinates(data && { latitude: data.latitude, longitude: data.longitude });
            setActive(true);
        } catch (exception) {
            if (dialog.current?.open) setError(addressError(exception));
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
                revision: revision.current,
                city: fields.get('city').trim(), street: fields.get('street').trim(), building: fields.get('building').trim(), ...coordinates,
            });
            onSaved(data);
            dialog.current.close();
        } catch (exception) {
            setError(addressError(exception));
        } finally {
            setBusy(false);
        }
    }

    async function remove() {
        setBusy(true);
        setError('');
        try {
            await removeCustomerAddress(revision.current);
            onSaved(null);
            dialog.current.close();
        } catch (exception) {
            setError(addressError(exception));
        } finally {
            setBusy(false);
        }
    }

    function placePin(position) {
        locationRequest.current++;
        setLocating(false);
        setError('');
        setCoordinates(position);
        setPinAddress('');
        const apply = mapFieldUpdates(addressForm.current, ['city', 'street', 'building'], autoFields.current);
        mapAddress.lookup(position, arabic ? 'ar' : 'en', data => {
            if (temporary) {
                setPinAddress([data.building, data.street, data.city].filter(Boolean).join(arabic ? '، ' : ', '));
            } else {
                apply(data);
            }
        });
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

    function locate(commit = false) {
        if (!window.isSecureContext || !navigator.geolocation) {
            setError(copy.locationUnavailable);
            return;
        }
        const requestId = ++locationRequest.current;
        setLocating(true);
        setError('');
        navigator.geolocation.getCurrentPosition(({ coords }) => {
            if (requestId !== locationRequest.current) return;
            const { latitude, longitude } = coords;
            setLocating(false);
            // Do not reuse an out-of-area fix on the next explicit location request.
            retryPosition.current = latitude < 29 || latitude > 33.5 || longitude < 34.9 || longitude > 39.4;
            if (retryPosition.current) {
                setError(copy.locationUnavailable);
                return;
            }
            if (commit) {
                onPinChange({ latitude, longitude });
                return;
            }
            placePin({ latitude, longitude });
            setCenter([latitude, longitude]);
        }, () => {
            if (requestId !== locationRequest.current) return;
            setLocating(false);
            setError(copy.locationUnavailable);
        }, { maximumAge: retryPosition.current ? 0 : 60000, timeout: 10000 });
    }

    const searchLocation = Boolean(onUseSaved);
    const usingSaved = location?.source === 'saved';
    const canClear = searchPin || usingSaved;
    const canRestore = location?.saved_city && !usingSaved;

    return <div className={'medicine-address' + (searchLocation ? ' medicine-search-location' : '')}>
        {manage && savedAddress ? <TablePopover icon="more" label={copy.locationOptions} variant="customer-profile-options">
            {close => <>
                <button type="button" disabled={busy} aria-haspopup="dialog" onClick={() => { close(); open(); }}>
                    <Icon name="location" />{copy.editSaved}
                </button>
                <button type="button" className="customer-profile-danger" disabled={busy} aria-haspopup="dialog"
                    onClick={() => { close(); open(true); }}><Icon name="delete" />{copy.removeSaved}</button>
            </>}
        </TablePopover> : <button ref={trigger} type="button" className="button secondary" disabled={busy} aria-haspopup={onPickOnMap ? undefined : 'dialog'}
            onClick={onPickOnMap ?? (() => open())}><Icon name="location" />{compact ? (arabic ? 'حدّد موقعك على الخريطة' : 'Set location on map') : searchLocation ? copy.searchLocation : temporary ? placesCopy.title
                : manage ? copy.addSaved : copy.trigger}</button>}
        {compact && <button type="button" className="button secondary" disabled={locating} onClick={() => locate(true)}>
            <svg className="device-position" aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" />
                <path d="M12 1v3m0 16v3M1 12h3m16 0h3" />
            </svg>
            {locating ? copy.locating : copy.device}
        </button>}
        {compact && error && !active && <Toast error>{error}</Toast>}
        {searchLocation && !compact && <span className="medicine-location-status" role="status" dir="auto">
            {searchPin ? copy.temporaryLocation : usingSaved ? location.saved_city : copy.nationwide}
        </span>}
        {searchLocation && canRestore && <button type="button" className="button secondary" onClick={onUseSaved}>
            <Icon name="location" />{copy.useSaved}
        </button>}
        {temporary && canClear && <button type="button" className="button secondary destructive-action" onClick={() => onPinChange(null)}>
            <Icon name="close" />{searchLocation ? copy.clearLocation : placesCopy.clear}
        </button>}
        <dialog ref={dialog} className="medicine-address-dialog" onCancel={event => event.stopPropagation()} aria-labelledby={titleId}
            onClose={event => {
                event.stopPropagation();
                mapAddress.clear();
                autoFields.current = {};
                setPinAddress('');
                locationRequest.current++;
                resetPlaceSearch();
                setPlaceText('');
                setLocating(false);
                setActive(false);
                setRemoving(false);
                trigger.current?.focus();
            }}>
            <div className="medicine-filter-heading">
                <h2 id={titleId}>{removing ? copy.removeTitle : temporary ? placesCopy.title : copy.title}</h2>
                <button type="button" className="medicine-icon" aria-label={copy.close}
                    onClick={() => dialog.current.close()}><Icon name="close" /></button>
            </div>
            {searchLocation && location?.saved_city && <button type="button" className="button secondary"
                onClick={() => { onUseSaved(); dialog.current.close(); }}><Icon name="location" />{copy.useSaved}</button>}
            <Notice error>{error}</Notice>
            {busy && !active && <Skeleton variant="compact" label={copy.loading} />}
            {active && !removing && <>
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
                {showSuggestions && searchMessage && (searchError && !searching
                    ? <Notice error>{searchMessage}</Notice>
                    : <p className="medicine-place-status" role="status">{searchMessage}</p>)}
                <p className="medicine-place-source"><a href="https://www.openstreetmap.org/copyright" target="_blank"
                    rel="noopener noreferrer">{placesCopy.source}</a></p>
            </>}
            {active && !removing && <form ref={addressForm} onSubmit={save}>
                {!temporary && ['city', 'street', 'building'].map(field => <Field key={field} label={copy[field]}>
                    <input name={field} maxLength={field === 'street' ? 150 : 100} defaultValue={address?.[field]} required />
                </Field>)}
                <button type="button" className="button secondary" disabled={locating} onClick={() => locate()}>
                    <Icon name="location" />{locating ? copy.locating : copy.device}
                </button>
                <Suspense fallback={<Skeleton variant="compact" label={copy.loading} />}>
                    <LocationPicker coordinates={coordinates} center={center} onChange={placePin} labels={copy} />
                </Suspense>
                {pinAddress && <p role="status" dir="auto">{pinAddress}</p>}
                {mapAddress.status === 'loading' && <p role="status">{copy.addressLoading}</p>}
                {mapAddress.status === 'missing' && <p role="status">{copy.addressMissing}</p>}
                {mapAddress.status === 'unavailable' && <Notice error>{copy.addressUnavailable}</Notice>}
                <button className="button primary" disabled={busy || locating || (temporary ? !coordinates : mapAddress.status === 'loading')}>{temporary ? placesCopy.use : copy.save}</button>
            </form>}
            {manage && active && removing && <>
                {address && <p dir="auto">{[address.city, address.street, address.building].join(arabic ? '، ' : ', ')}</p>}
                <p>{copy.removeHelp}</p>
                <div className="customer-reservation-links">
                    <button className="button secondary" type="button" disabled={busy} onClick={() => dialog.current.close()}><Icon name="close" />{copy.keep}</button>
                    <button className="button danger" type="button" disabled={busy} onClick={remove}><Icon name="delete" />{copy.confirmRemoval}</button>
                </div>
            </>}
        </dialog>
    </div>;
}
