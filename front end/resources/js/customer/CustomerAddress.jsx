import { lazy, Suspense, useState } from 'react';
import { Field, Modal, Notice } from '../admin/ui';
import { saveCustomerAddress } from '../services/customerAddress';

const LocationPicker = lazy(() => import('../admin/JordanMap').then(module => ({ default: module.LocationPicker })));

export function CustomerAddress({ address, onSave, onClose }) {
    const [coordinates, setCoordinates] = useState(address ? { latitude: address.latitude, longitude: address.longitude } : null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function save(event) {
        event.preventDefault();
        if (!coordinates) {
            setError('Place a pin at your address.');
            return;
        }
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        setBusy(true);
        setError('');
        try {
            const { data } = await saveCustomerAddress({ ...fields, ...coordinates });
            onSave(data);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <Modal title="Your saved address" onClose={onClose}>
        <Notice error>{error}</Notice>
        <form onSubmit={save} className="reservation-address-form">
            <p>Your address is private and is used to find pharmacies near you.</p>
            <Field label="City"><input name="city" autoComplete="address-level2" defaultValue={address?.city} maxLength={100} required /></Field>
            <Field label="Street"><input name="street" autoComplete="address-line1" defaultValue={address?.street} maxLength={150} required /></Field>
            <Field label="Building"><input name="building" autoComplete="address-line2" defaultValue={address?.building} maxLength={100} required /></Field>
            <Suspense fallback={<p role="status">Loading map…</p>}>
                <LocationPicker coordinates={coordinates} onChange={setCoordinates} locationLabel="Address" />
            </Suspense>
            <button className="button primary" disabled={busy}>Save address</button>
        </form>
    </Modal>;
}
