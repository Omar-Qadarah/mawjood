import { useEffect, useState } from 'react';
import { cancelReservation, completeReservation, getReservationDetails, reviewReservation } from '../services/reservations';
import { Details, Field, Modal, Notice, Status } from './ui';

const ammanTime = new Intl.DateTimeFormat('en-JO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Amman',
});

export function formatReservationTime(value) {
    return value ? <time dateTime={value}>{ammanTime.format(new Date(value))}</time> : '—';
}

function amount(value, currency) {
    if (value == null) return '—';
    return currency ? value + ' ' + currency : value;
}

export function ReservationDetails({ reservation, ownerView, onClose, onUpdated }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [decision, setDecision] = useState(null);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [showPrescription, setShowPrescription] = useState(false);
    const [prescriptionError, setPrescriptionError] = useState(false);
    const [showPickerId, setShowPickerId] = useState(false);
    const [pickerIdError, setPickerIdError] = useState(false);
    const reservationId = reservation.id;

    useEffect(() => {
        const request = new AbortController();
        getReservationDetails(ownerView, reservationId, request.signal)
            .then((response) => { if (!request.signal.aborted) setData(response.data); })
            .catch((exception) => { if (!request.signal.aborted) setError(exception.message); });

        return () => request.abort();
    }, [ownerView, reservationId]);

    async function saveDecision(action, body, notice) {
        setSaving(true);
        setError('');
        setMessage('');
        try {
            const { data: updated } = await action(ownerView, reservationId, body);
            setData(updated);
            setDecision(null);
            setMessage(notice);
            onUpdated();
        } catch (exception) {
            setError(exception.message);
            const current = await getReservationDetails(ownerView, reservationId).catch(() => null);
            if (current) setData(current.data);
        } finally {
            setSaving(false);
        }
    }

    function review(status, fields) {
        const body = status === 'rejected' ? {
            status,
            decline_reason_code: fields.get('decline_reason_code'),
            internal_decline_note: fields.get('internal_decline_note').trim() || null,
        } : { status };
        return saveDecision(reviewReservation, body,
            status === 'confirmed' ? 'Reservation confirmed.' : 'Reservation rejected.');
    }

    function complete(event) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        return saveDecision(completeReservation, {
            pickup_code: fields.get('pickup_code'), originals_verified: fields.has('originals_verified'),
        }, 'Reservation completed.');
    }

    const pricing = data?.pricing ?? data?.receipt;
    const canReview = Boolean(onUpdated && data?.status === 'pending');
    const canComplete = Boolean(onUpdated && data?.status === 'confirmed' && data.pickup_deadline);
    const canCancel = Boolean(onUpdated && ['pending', 'confirmed'].includes(data?.status));
    const cancelButton = canCancel && <button className="button secondary destructive-action" type="button" disabled={saving}
        onClick={() => setDecision('cancel')}>Cancel reservation</button>;

    return <Modal title={'Reservation ' + reservation.code} onClose={() => { if (!saving) onClose(); }} wide>
        <Notice error>{error}</Notice>
        <Notice>{message}</Notice>
        {!data && !error && <Notice>Loading reservation details…</Notice>}
        {data && <>
            <Details values={{
                Status: <Status status={data.status} />,
                Pharmacy: data.pharmacy.name_en,
                ...(data.customer && { Customer: data.customer.name }),
                ...(data.created_at && { 'Placed (Jordan time)': formatReservationTime(data.created_at) }),
                'Status updated': formatReservationTime(data.status_changed_at),
                ...(data.response_deadline && { 'Response deadline': formatReservationTime(data.response_deadline) }),
                ...(data.pickup_deadline && { 'Pickup deadline': formatReservationTime(data.pickup_deadline) }),
                ...(data.decline_reason && { 'Decline reason': data.decline_reason }),
                ...(data.rejection_reason && { 'Internal decline note': data.rejection_reason }),
                ...(data.customer_cancellation_reason && { 'Customer cancellation reason': data.customer_cancellation_reason }),
                ...(data.attention_reason && { 'Needs attention': data.attention_reason.replaceAll('_', ' ') }),
                ...(data.customer_note && { 'Customer note': data.customer_note }),
            }} />
            {data.picker_id_image_url && <div className="reservation-review">
                <button type="button" className="button secondary" onClick={() => {
                    setShowPickerId(!showPickerId);
                    setPickerIdError(false);
                }}>{showPickerId ? 'Hide pickup ID' : 'View pickup ID'}</button>
                {showPickerId && (pickerIdError ? <Notice error>The pickup ID image is unavailable.</Notice>
                    : <img className="reservation-prescription" src={data.picker_id_image_url} alt="Pickup person’s ID"
                        onError={() => setPickerIdError(true)} />)}
            </div>}
            {data.prescription_image_url && <div className="reservation-review">
                <button className="button secondary small" type="button" aria-expanded={showPrescription} onClick={() => {
                    setPrescriptionError(false);
                    setShowPrescription(!showPrescription);
                }}>{showPrescription ? 'Hide prescription' : 'View prescription'}</button>
                {showPrescription && (prescriptionError ? <Notice error>The prescription image is unavailable.</Notice>
                    : <img className="reservation-prescription" src={data.prescription_image_url} alt="Prescription attached to this reservation"
                        onError={() => setPrescriptionError(true)} />)}
            </div>}
            <div className="table-section-heading"><h3>Reserved items</h3></div>
            <div className="table-scroll"><table aria-label="Reserved items">
                <thead><tr>
                    <th scope="col">Medicine</th><th scope="col">Quantity</th>
                    <th scope="col">Unit price</th><th scope="col">Stock batches</th>
                </tr></thead>
                <tbody>{data.items.length ? data.items.map((item) => <tr key={item.id}>
                    <td>{item.medicine_name_snapshot}</td>
                    <td>{item.quantity}</td>
                    <td>{amount(item.unit_price, pricing?.currency)}</td>
                    <td>{item.allocations.length ? item.allocations.map((allocation) => <span className="table-secondary" key={allocation.id}>
                        {allocation.batch_no} · {allocation.quantity} · {allocation.status}
                    </span>) : '—'}</td>
                </tr>) : <tr><td className="empty" colSpan="4">No items recorded.</td></tr>}</tbody>
            </table></div>
            {pricing && <>
                <div className="table-section-heading"><h3>Pricing</h3></div>
                <Details values={{
                    Subtotal: amount(pricing.subtotal, pricing.currency),
                    'Service fee': amount(pricing.service_fee, pricing.currency),
                    Total: amount(pricing.total, pricing.currency),
                    ...(data.receipt && { 'Picked up': formatReservationTime(data.receipt.picked_up_at) }),
                }} />
            </>}
        </>}
        {canCancel && decision === 'cancel' ? <div className="reservation-review">
            <p>Cancelling this reservation releases its held stock.</p>
            <footer className="form-actions">
                <button className="button secondary" type="button" disabled={saving} onClick={() => setDecision(null)}>Back</button>
                <button className="button danger" type="button" disabled={saving}
                    onClick={() => saveDecision(cancelReservation, undefined, 'Reservation cancelled.')}>
                    {saving ? 'Cancelling…' : 'Confirm cancellation'}
                </button>
            </footer>
        </div> : canComplete ? <form className="reservation-review" onSubmit={complete}>
            <Field label="Customer pickup code"><input type="text" name="pickup_code" inputMode="numeric"
                pattern="[0-9]{6}" maxLength={6} autoComplete="off" required disabled={saving}
                aria-describedby="pickup-code-help" /></Field>
            <small id="pickup-code-help" className="table-secondary">Enter the six-digit code shown by the customer.</small>
            {data.pickup_documents_required && (data.picker_id_image_url && data.prescription_image_url
                ? <label><input type="checkbox" name="originals_verified" required /> I checked the pickup person’s original ID and prescription.</label>
                : <Notice error>The customer must upload the pickup ID and prescription before completion.</Notice>)}
            <footer className="form-actions">
                <button className="button secondary" type="button" disabled={saving} onClick={onClose}>Done</button>
                {cancelButton}
                <button className="button primary" type="submit" disabled={saving || (data.pickup_documents_required && (!data.picker_id_image_url || !data.prescription_image_url))}>
                    {saving ? 'Completing…' : 'Complete reservation'}
                </button>
            </footer>
        </form> : canReview && decision === 'reject' ? <form className="reservation-review" onSubmit={(event) => {
            event.preventDefault();
            review('rejected', new FormData(event.currentTarget));
        }}>
            <Field label="Decline reason shown to the customer">
                <select name="decline_reason_code" defaultValue="" required disabled={saving}>
                    <option value="" disabled>Select a reason</option>
                    {data.decline_reasons.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
            </Field>
            <Field label="Internal decline note (optional)">
                <textarea name="internal_decline_note" maxLength={255} rows={3} disabled={saving} />
            </Field>
            <footer className="form-actions">
                <button className="button secondary" type="button" disabled={saving} onClick={() => setDecision(null)}>Back</button>
                <button className="button danger" type="submit" disabled={saving}>Reject reservation</button>
            </footer>
        </form> : <footer className="form-actions">
            <button type="button" className="button secondary" onClick={onClose} disabled={saving}>Done</button>
            {cancelButton}
            {canReview && <>
                <button type="button" className="button secondary destructive-action" disabled={saving} onClick={() => setDecision('reject')}>Reject</button>
                <button type="button" className="button primary" disabled={saving} onClick={() => review('confirmed')}>
                    {saving ? 'Confirming…' : 'Confirm reservation'}
                </button>
            </>}
        </footer>}
    </Modal>;
}
