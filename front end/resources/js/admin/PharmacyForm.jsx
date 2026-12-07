import { lazy, Suspense, useRef, useState } from 'react';
import { mapFieldUpdates, useMapAddress } from '../hooks/mapAddress';
import { places } from '../places';
import { weekdays } from '../pharmacyHours';
import { Field, Icon, Modal, Notice } from './ui';

const LocationPicker = lazy(() => import('./JordanMap').then(module => ({ default: module.LocationPicker })));

function readWeeklyHours(hours) {
    if (Array.isArray(hours)) return hours.filter((slot) => slot?.day);
    return weekdays.flatMap(([day]) => {
        const entry = typeof hours?.[day] === 'string' ? hours[day].match(/^(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/) : null;
        return entry ? [{ day, opens_at: entry[1], closes_at: entry[2] }] : [];
    });
}

function timeInputValue(field, value) {
    return field === 'closes_at' && value === '24:00' ? '00:00' : value;
}

function scheduleValue(field, value) {
    return field === 'closes_at' && value === '00:00' ? '24:00' : value;
}

function WeeklyHours({ schedule, onChange, hasLegacy }) {
    function toggle(day) {
        const isSelected = schedule.some((slot) => slot.day === day);
        onChange(isSelected ? schedule.filter((slot) => slot.day !== day) : [...schedule, { day, opens_at: '09:00', closes_at: '17:00' }]);
    }

    return <fieldset className="wide fieldset weekly-hours"><legend>Weekly opening hours</legend>
        <p>Select the days the pharmacy opens and set the hours for each day.</p>
        {hasLegacy && <p className="help-note">Previously saved hours are kept unless you change this weekly schedule.</p>}
        <div className="day-buttons" aria-label="Weekdays">
            {weekdays.map(([day, label]) => <button className="day-button" aria-label={label} aria-pressed={schedule.some((slot) => slot.day === day)} type="button" key={day} onClick={() => toggle(day)}>{label.slice(0, 3)}</button>)}
        </div>
        {weekdays.map(([day, label]) => {
            const indices = schedule.flatMap((slot, index) => slot.day === day ? [index] : []);
            if (!indices.length) return null;

            return <div className="weekly-day" key={day}>
                <strong>{label}</strong>
                <div className="time-slots">{indices.map((index, position) => <div className="time-slot" key={index}>
                    {['opens_at', 'closes_at'].map((field) => {
                        const action = field === 'opens_at' ? 'opens' : 'closes';
                        return <Field key={field} label={action === 'opens' ? 'Opens' : 'Closes'}>
                            <input type="time" required name={'slot-' + index + '-' + field} aria-label={label + ' ' + action + (position ? ' slot ' + (position + 1) : '')}
                                value={timeInputValue(field, schedule[index][field])} onInput={(event) => onChange(schedule.map((entry, entryIndex) =>
                                    entryIndex === index ? { ...entry, [field]: scheduleValue(field, event.target.value) } : entry))} />
                        </Field>;
                    })}
                    {indices.length > 1 && <button type="button" className="icon-button destructive-action" aria-label={'Remove ' + label + ' slot ' + (position + 1)}
                        onClick={() => onChange(schedule.filter((_, entryIndex) => entryIndex !== index))}><Icon name="close" size={15} /></button>}
                </div>)}
                <button type="button" className="text-button" onClick={() => onChange([...schedule, { day, opens_at: '', closes_at: '' }])}>Add time slot</button>
                </div>
            </div>;
        })}
    </fieldset>;
}

function DatedHours({ schedule, onChange }) {
    return <fieldset className="wide fieldset weekly-hours"><legend>Hours for specific dates</legend>
        {schedule.map((slot, index) => <div className="dated-hours" key={index}>
            {[['date', 'Date'], ['opens_at', 'Opens'], ['closes_at', 'Closes']].map(([field, label]) => <Field key={field} label={label}>
                <input type={field === 'date' ? 'date' : 'time'} aria-label={label + ' for date slot ' + (index + 1)} required
                    value={timeInputValue(field, slot[field])} onChange={(event) => onChange(schedule.map((entry, position) => position === index
                        ? { ...entry, [field]: scheduleValue(field, event.target.value) } : entry))} />
            </Field>)}
            <button type="button" className="icon-button destructive-action" aria-label={'Remove date slot ' + (index + 1)}
                onClick={() => onChange(schedule.filter((_, position) => position !== index))}><Icon name="close" size={15} /></button>
        </div>)}
        <button type="button" className="button secondary" onClick={() => onChange([...schedule, { date: '', opens_at: '09:00', closes_at: '17:00' }])}>Add date slot</button>
    </fieldset>;
}

const fields = [
    ['name_ar', 'Arabic name'], ['name_en', 'English name'], ['license_no', 'License number'],
    ['phone', 'Jordan phone'], ['email', 'Email'], ['address', 'Address'],
];

export const pharmacyNamePatterns = {
    name_ar: /^(?=.*(?=\p{Script=Arabic})\p{L})(?:(?=\p{Script=Arabic})\p{L}|\p{M}|[ .،&’'–-])+$/u,
    name_en: /^(?=.*[A-Za-z])[A-Za-z .&’'–-]+$/,
};

export function PharmacyForm({ pharmacy, initialFields, registration = false, ownerEditing = false, inline = false, onClose, onSave }) {
    const [governorate, setGovernorate] = useState(pharmacy?.governorate || '');
    const [mapGovernorate, setMapGovernorate] = useState(governorate);
    const [city, setCity] = useState(pharmacy?.city || '');
    const [coordinates, setCoordinates] = useState(pharmacy ? { latitude: Number(pharmacy.latitude), longitude: Number(pharmacy.longitude) } : null);
    const [weekly, setWeekly] = useState(() => readWeeklyHours(pharmacy?.opening_hours));
    const [dated, setDated] = useState(() => Array.isArray(pharmacy?.opening_hours)
        ? pharmacy.opening_hours.filter((slot) => slot?.date)
        : []);
    const [hoursChanged, setHoursChanged] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const formRef = useRef(null);
    const areaRevision = useRef(0);
    const autoFields = useRef({});
    const mapAddress = useMapAddress();
    const cities = places[governorate]?.cities ?? [];
    const savedHours = pharmacy?.opening_hours;
    const hasLegacy = savedHours != null && (!Array.isArray(savedHours) || savedHours.some((slot) => !slot?.day && !slot?.date));

    function chooseLocation(position) {
        setCoordinates(position);
        const revision = areaRevision.current;
        const apply = mapFieldUpdates(formRef.current, ['address'], autoFields.current);
        mapAddress.lookup(position, 'en', address => {
            const streetAddress = [address.building, address.street].filter(Boolean).join(' ');
            apply({ address: streetAddress ? [streetAddress, address.city].filter(Boolean).join(', ') : '' });
            if (areaRevision.current !== revision || !address.governorate) return;
            setGovernorate(address.governorate);
            setCity(current => address.directory_city || (places[address.governorate]?.cities.includes(current) ? current : ''));
        });
    }

    async function submit(event) {
        event.preventDefault();
        setError('');
        const form = new FormData(event.currentTarget);
        const body = Object.fromEntries([...form].filter(([key]) => !key.startsWith('slot-')));
        const schedule = weekly.map(({ day }, index) => ({
            day,
            opens_at: form.get('slot-' + index + '-opens_at'),
            closes_at: scheduleValue('closes_at', form.get('slot-' + index + '-closes_at')),
        }));
        if (!coordinates) {
            setError('Place the pharmacy pin on the map before saving.');
            return;
        }
        if (!governorate || (ownerEditing && governorate === pharmacy.governorate)) delete body.governorate;
        if (ownerEditing && city === pharmacy.city) delete body.city;

        if (pharmacy) {
            for (const [key] of fields) {
                if (key in body && body[key] === (pharmacy[key] ?? '')) delete body[key];
            }
        }

        if (body.name_ar !== undefined && !pharmacyNamePatterns.name_ar.test(body.name_ar)) {
            setError('Enter the Arabic name using Arabic letters.');
            return;
        }
        if (body.name_en !== undefined && !pharmacyNamePatterns.name_en.test(body.name_en)) {
            setError('Enter the English name using English letters.');
            return;
        }

        if (hoursChanged || !pharmacy || JSON.stringify(schedule) !== JSON.stringify(weekly)) {
            const openingHours = [...schedule, ...dated];
            if (openingHours.some((slot) => slot.closes_at <= slot.opens_at)) {
                setError('Each closing time must be later than its opening time.');
                return;
            }
            body.opening_hours = openingHours;
        }

        setBusy(true);
        try {
            if (!ownerEditing || coordinates.latitude !== Number(pharmacy.latitude)) body.latitude = coordinates.latitude;
            if (!ownerEditing || coordinates.longitude !== Number(pharmacy.longitude)) body.longitude = coordinates.longitude;
            await onSave(body);
            if (!inline) onClose();
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    const form = <form ref={formRef} className="form-grid" onSubmit={submit}>
            <div className="wide"><Notice error>{error}</Notice></div>
            {fields.map(([key, label]) => <Field label={label} key={key} wide={key === 'address' && !registration}>
                <input name={ownerEditing && key === 'license_no' ? undefined : key} readOnly={ownerEditing && key === 'license_no'} dir={key === 'name_ar' ? 'rtl' : undefined} lang={key === 'name_ar' ? 'ar' : undefined}
                    type={key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
                    defaultValue={pharmacy?.[key] ?? initialFields?.[key] ?? ''} maxLength={key === 'address' ? 255 : key === 'license_no' ? 100 : key === 'phone' ? 30 : key === 'email' ? 190 : 150}
                    required={!['phone', 'email'].includes(key)} placeholder={key === 'phone' ? '079 123 4567' : undefined} />
            </Field>)}
            {!registration && !ownerEditing && <Field label={pharmacy ? 'Add owner by email (optional)' : 'Owner’s account email'}>
                <input name="owner_email" type="email" maxLength={190} required={!pharmacy} />
            </Field>}
            <Field label="Governorate"><select name="governorate" value={governorate} required={!pharmacy || Boolean(pharmacy.governorate)}
                onChange={(event) => {
                    areaRevision.current++;
                    setGovernorate(event.target.value);
                    setMapGovernorate(event.target.value);
                    setCity('');
                }}>
                <option value="">Choose a governorate</option>{Object.keys(places).map((name) => <option key={name}>{name}</option>)}
            </select></Field>
            <Field label="City"><select name="city" value={city} onChange={(event) => {
                areaRevision.current++;
                setCity(event.target.value);
            }} required>
                <option value="">Choose a city</option>{cities.map((name) => <option key={name}>{name}</option>)}
                {city && !cities.includes(city) && <option value={city}>{city} (existing)</option>}
            </select></Field>
            <Suspense fallback={<p className="wide" role="status">Loading location map…</p>}>
                <LocationPicker coordinates={coordinates} governorate={mapGovernorate} center={places[mapGovernorate]?.center} onChange={chooseLocation} />
            </Suspense>
            {mapAddress.status !== 'idle' && <p className="wide" role="status">
                {mapAddress.status === 'loading' ? 'Looking up the address in OpenStreetMap…'
                    : mapAddress.status === 'found' ? 'Review the address details found for this pin.'
                    : 'No address details could be filled. Enter the address manually.'}
            </p>}
            {!registration && !ownerEditing && <Field label="Status"><select name="status" defaultValue={pharmacy?.status ?? 'pending'}>
                {['pending', 'active', 'suspended'].map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
            </select></Field>}
            <WeeklyHours schedule={weekly} hasLegacy={hasLegacy && !hoursChanged} onChange={(next) => { setWeekly(next); setHoursChanged(true); }} />
            {(ownerEditing || registration) && <DatedHours schedule={dated} onChange={(next) => { setDated(next); setHoursChanged(true); }} />}
            <footer className="form-actions wide"><button type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button><button className="button primary" disabled={busy || mapAddress.status === 'loading'}>{busy ? 'Saving…' : registration ? 'Submit application' : pharmacy ? 'Save changes' : 'Create pharmacy'}</button></footer>
        </form>;

    if (inline) return <div className="panel owner-application-form">{form}</div>;

    return <Modal title={registration ? 'Register a pharmacy' : pharmacy ? 'Edit pharmacy' : 'Add pharmacy'} onClose={() => { if (!busy) onClose(); }} wide>
        {form}
    </Modal>;
}
