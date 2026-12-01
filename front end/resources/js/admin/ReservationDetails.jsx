import { useEffect, useState } from 'react';
import { api } from './api';
import { Details, Modal, Notice, Status } from './ui';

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

export function ReservationDetails({ reservation, endpoint, onClose }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        const request = new AbortController();
        api(endpoint + '/' + reservation.id, { signal: request.signal })
            .then((response) => { if (!request.signal.aborted) setData(response.data); })
            .catch((exception) => { if (!request.signal.aborted) setError(exception.message); });

        return () => request.abort();
    }, [endpoint, reservation.id]);

    const pricing = data?.pricing ?? data?.receipt;

    return <Modal title={'Reservation ' + reservation.code} onClose={onClose} wide>
        <Notice error>{error}</Notice>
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
        <footer className="form-actions"><button type="button" className="button secondary" onClick={onClose}>Done</button></footer>
    </Modal>;
}
