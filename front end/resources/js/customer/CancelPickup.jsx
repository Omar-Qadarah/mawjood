import { useState } from 'react';
import { Field, Notice } from '../admin/ui';
import { cancelCustomerReservation } from '../services/reservations';

export default function CancelPickup({ reservation, reasons, onCancelled }) {
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    if (reservation.customer_cancellation_reason) {
        return <small className="table-secondary">Cancellation reason: {reservation.customer_cancellation_reason}</small>;
    }

    if (reservation.customer_cancellation === 'contact_pharmacy') {
        return <small className="table-secondary">Contact the pharmacy to cancel after starting Stripe test checkout.</small>;
    }

    if (reservation.customer_cancellation !== 'available') return null;

    async function confirm(event) {
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get('reason');
        setBusy(true);
        setError('');
        try {
            await cancelCustomerReservation(reservation.id, reason);
            setConfirming(false);
            onCancelled(reservation);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return confirming ? <form className="customer-cancel-confirmation" onSubmit={confirm}>
        <p>Cancel pickup at {reservation.pharmacy}?</p>
        <Field label="Cancellation reason">
            <select name="reason" defaultValue="" required disabled={busy}>
                <option value="" disabled>Select a reason</option>
                {Object.entries(reasons).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
        </Field>
        <div className="customer-reservation-links">
            <button className="button secondary" type="button" disabled={busy}
                onClick={() => { setConfirming(false); setError(''); }}>Keep reservation</button>
            <button className="button danger" type="submit" disabled={busy}>
                {busy ? 'Cancelling…' : 'Confirm cancellation'}
            </button>
        </div>
        <Notice error>{error}</Notice>
    </form> : <button className="button secondary destructive-action" type="button"
        aria-label={'Cancel reservation ' + reservation.code} onClick={() => setConfirming(true)}>Cancel reservation</button>;
}
