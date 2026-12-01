import { useEffect, useState } from 'react';
import { api } from './api';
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

export function ReservationDetails({ reservation, endpoint, onClose, onReviewed }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [rejecting, setRejecting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const url = endpoint + '/' + reservation.id;

    useEffect(() => {
        const request = new AbortController();
        api(url, { signal: request.signal })
            .then((response) => { if (!request.signal.aborted) setData(response.data); })
            .catch((exception) => { if (!request.signal.aborted) setError(exception.message); });

        return () => request.abort();
    }, [url]);

    async function review(status, reason = '') {
        setSaving(true);
        setError('');
        try {
            const { data: updated } = await api(url, {
                method: 'PATCH',
                body: status === 'rejected' ? { status, rejection_reason: reason.trim() || null } : { status },
            });
            setData(updated);
            setRejecting(false);
            setMessage(status === 'confirmed' ? 'Reservation confirmed.' : 'Reservation rejected.');
            onReviewed();
        } catch (exception) {
            setError(exception.message);
            const current = await api(url).catch(() => null);
            if (current) setData(current.data);
        } finally {
            setSaving(false);
        }
    }

    const pricing = data?.pricing ?? data?.receipt;
    const canReview = Boolean(onReviewed && data?.status === 'pending');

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
                ...(data.rejection_reason && { 'Rejection reason': data.rejection_reason }),
                ...(data.attention_reason && { 'Needs attention': data.attention_reason.replaceAll('_', ' ') }),
                ...(data.customer_note && { 'Customer note': data.customer_note }),
            }} />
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
        {canReview && rejecting ? <form className="reservation-review" onSubmit={(event) => {
            event.preventDefault();
            review('rejected', new FormData(event.currentTarget).get('rejection_reason'));
        }}>
            <Field label="Rejection reason (optional)"><textarea name="rejection_reason" maxLength={255}
                rows={3} disabled={saving} /></Field>
            <footer className="form-actions">
                <button className="button secondary" type="button" disabled={saving} onClick={() => setRejecting(false)}>Back</button>
                <button className="button danger" type="submit" disabled={saving}>Reject reservation</button>
            </footer>
        </form> : <footer className="form-actions">
            <button type="button" className="button secondary" onClick={onClose} disabled={saving}>Done</button>
            {canReview && <>
                <button type="button" className="button secondary" disabled={saving} onClick={() => setRejecting(true)}>Reject</button>
                <button type="button" className="button primary" disabled={saving} onClick={() => review('confirmed')}>
                    {saving ? 'Confirming…' : 'Confirm reservation'}
                </button>
            </>}
        </footer>}
    </Modal>;
}
