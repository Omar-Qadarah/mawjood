import { lazy, Suspense, useId, useRef, useState } from 'react';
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
    title: 'اختر موقع البحث', search: 'ابحث عن مدينة أو مكان', find: 'ابحث عن مكان',
    use: 'استخدم هذا الموقع', clear: 'إزالة دبوس البحث',
    empty: 'لا توجد نتائج في دليل موجود. يمكنك وضع دبوس على الخريطة.',
} : {
    title: 'Choose a search location', search: 'Search for a city or place', find: 'Find a place',
    use: 'Use this location', clear: 'Clear search pin',
    empty: 'No places matched in the Mawjood directory. You can drop a pin on the map.',
};

export default function CustomerSearchAddress({ onSaved, manage = false, searchPin, onPinChange }) {
    const dialog = useRef(null);
    const titleId = useId();
    const trigger = useRef(null);
    const locationRequest = useRef(0);
    const placeRequest = useRef(null);
    const temporary = Boolean(onPinChange);
    const [places, setPlaces] = useState(null);
    const [searching, setSearching] = useState(false);
    const [center, setCenter] = useState(null);
    const [address, setAddress] = useState(null);
    const [coordinates, setCoordinates] = useState(null);
    const [active, setActive] = useState(false);
    const [busy, setBusy] = useState(false);
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState('');
    const [removing, setRemoving] = useState(false);

    async function open() {
        setError('');
        setPlaces(null);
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

    async function findPlaces(event) {
        event.preventDefault();
        const q = new FormData(event.currentTarget).get('place').trim();
        if (q.length < 2) return;
        placeRequest.current?.abort();
        const pending = new AbortController();
        placeRequest.current = pending;
        setSearching(true);
        setPlaces(null);
        setError('');
        try {
            const { data } = await request('/places/search', { query: { q }, signal: pending.signal });
            if (!pending.signal.aborted) setPlaces(data);
        } catch (exception) {
            if (!pending.signal.aborted) setError(exception.message);
        } finally {
            if (!pending.signal.aborted) setSearching(false);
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
                placeRequest.current?.abort();
                setSearching(false);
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
                <form className="medicine-place-search" onSubmit={findPlaces}>
                    <Field label={placesCopy.search}><input name="place" type="search" required minLength={2} maxLength={100} /></Field>
                    <button className="button secondary" disabled={searching}>{searching ? copy.loading : placesCopy.find}</button>
                </form>
                {places?.length === 0 && <p role="status">{placesCopy.empty}</p>}
                {places?.length > 0 && <ul className="medicine-place-results">{places.map(place => <li key={place.label}>
                    <button type="button" className="text-button" onClick={() => {
                        placePin({ latitude: place.latitude, longitude: place.longitude });
                        setCenter([place.latitude, place.longitude]);
                        setPlaces(null);
                    }}>{place.label}</button>
                </li>)}</ul>}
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
