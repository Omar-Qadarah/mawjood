import { useEffect, useState } from 'react';
import { Field, Notice, Status } from '../admin/ui';
import { listCustomerReservations } from '../services/reservations';
import CancelPickup from './CancelPickup';
import ContactPharmacyLink from './ContactPharmacyLink';
import ReceiptLinks from './ReceiptLinks';
import PickupPayment from './PickupPayment';
import LinkedPrescriptionReservations from './LinkedPrescriptionReservations';

export default function MyReservations() {
    const [status, setStatus] = useState('active');
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(true);
    const [revision, setRevision] = useState(0);
    const [confirmation, setConfirmation] = useState('');

    useEffect(() => {
        const request = new AbortController();
        setBusy(true);
        setError('');
        listCustomerReservations({ status, page }, request.signal)
            .then(data => {
                if (data.last_page < page) {
                    setPage(data.last_page);
                } else {
                    setResult(data);
                }
            })
            .catch(exception => {
                if (!request.signal.aborted) {
                    setResult(null);
                    setError(exception.message);
                }
            })
            .finally(() => { if (!request.signal.aborted) setBusy(false); });
        return () => request.abort();
    }, [status, page, revision]);

    function handleCancelled(reservation) {
        setResult(null);
        setConfirmation('Reservation ' + reservation.code + ' was cancelled.');
        setRevision(current => current + 1);
    }

    return <section className="panel reservation-panel" aria-busy={busy}>
        <Field label="Reservation status">
            <select value={status} onChange={event => { setResult(null); setStatus(event.target.value); setPage(1); }}>
                <option value="active">Active</option>
                <option value="past">Past</option>
            </select>
        </Field>
        <Notice error>{error}</Notice>
        <Notice>{confirmation}</Notice>
        {busy && <p role="status">Loading reservations…</p>}
        {!busy && result?.data.length === 0 && <p>You have no {status} reservations.</p>}
        <ul className="reservation-lines">{result?.data.map(reservation => reservation.linked_reservations ? <li key={reservation.id}>
            <LinkedPrescriptionReservations reservations={reservation.linked_reservations} reasons={result.cancellation_reasons} onCancelled={handleCancelled}
                remaining={{ items: reservation.remaining_items, resumeFromId: reservation.resume_from_id }} />
        </li> : <li key={reservation.id}>
            <div><strong>{reservation.pharmacy}</strong>
                <small className="table-secondary">{reservation.code} · {new Date(reservation.created_at).toLocaleDateString()}</small>
                {reservation.decline_message && <small className="table-secondary">{reservation.decline_message}</small>}
                <PickupPayment payment={reservation.payment} />
            </div>
            <Status status={reservation.status} />
            <div className="customer-reservation-links">
                <a className="button secondary" href={'/reserve?reservation=' + reservation.id}>View reservation {reservation.code}</a>
                <ContactPharmacyLink reservation={reservation} />
                <ReceiptLinks reservation={reservation} />
                <CancelPickup reservation={reservation} reasons={result.cancellation_reasons} onCancelled={handleCancelled} />
                {reservation.can_resume_prescription
                    ? <a className="button primary" href={'/read-prescription?continue_from=' + reservation.id}>
                        {reservation.standalone_retry
                            ? (reservation.status === 'rejected' ? 'Search another pharmacy' : 'Search pharmacies again')
                            : 'Search remaining medicines'}
                    </a>
                    : reservation.standalone_retry && <a className="button primary" href="/reserve">Start a new medicine search</a>}
            </div>
        </li>)}</ul>
        {result?.last_page > 1 && <nav className="customer-list-pagination" aria-label="Reservation pages">
            <button className="button secondary" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page} of {result.last_page}</span>
            <button className="button secondary" disabled={busy || page >= result.last_page} onClick={() => setPage(page + 1)}>Next</button>
        </nav>}
        <a className="text-button" href="/reserve">New reservation</a>
    </section>;
}
