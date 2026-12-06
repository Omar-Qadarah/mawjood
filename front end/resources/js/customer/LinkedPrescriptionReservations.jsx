import { useState } from 'react';
import { Notice, Status } from '../admin/ui';
import { getPickupCode } from '../services/reservations';
import CancelPickup from './CancelPickup';
import ContactPharmacyLink from './ContactPharmacyLink';
import ReceiptLinks from './ReceiptLinks';
import PickupPayment from './PickupPayment';
import PickupCheckout from './PickupCheckout';

function PharmacyPickupCode({ reservation }) {
    const [code, setCode] = useState(null);
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function togglePickupCode() {
        if (visible) {
            setVisible(false);
            return;
        }
        setBusy(true);
        setError('');
        try {
            const { data } = await getPickupCode(reservation.id);
            setCode(data.pickup_code);
            setVisible(true);
        } catch (exception) {
            setError(exception.message);
        } finally {
            setBusy(false);
        }
    }

    return <div className="linked-pickup-code">
        <button className="button primary" type="button" disabled={busy} onClick={togglePickupCode}>
            {busy ? 'Loading pickup code…' : visible ? 'Hide pickup code' : 'Show pickup code'}
        </button>
        {visible && <p role="status">Pickup code <strong dir="ltr">{code}</strong></p>}
        <Notice error>{error}</Notice>
    </div>;
}

export default function LinkedPrescriptionReservations({ reservations, remaining, reasons, onCancelled, checkoutProps }) {
    return <article className="linked-prescription">
        <h2>Linked reservations</h2>
        <div className="linked-prescription-pharmacies">
            {reservations.map(reservation => <section className="linked-prescription-pharmacy" key={reservation.id} id={'pickup-' + reservation.id}>
                <header>
                    <h3>{reservation.pharmacy}</h3>
                    {reservation.status === 'pending' ? <span>Awaiting confirmation</span> : <Status status={reservation.status} />}
                </header>
                <PickupPayment payment={reservation.payment} />
                <PickupCheckout reservation={reservation} {...checkoutProps} />
                {reservation.decline_message && <small className="table-secondary">{reservation.decline_message}</small>}
                <ul className="reservation-lines">
                    {reservation.items.map((item, index) => <li key={index}>
                        <span>{item.medicine_name_snapshot}</span>
                        <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                    </li>)}
                </ul>
                {reservation.status === 'confirmed' && <PharmacyPickupCode reservation={reservation} />}
                <div className="customer-reservation-links">
                    <a className="button secondary" href={'/reserve?reservation=' + reservation.id}>
                        View reservation {reservation.code}
                    </a>
                    <ContactPharmacyLink reservation={reservation} />
                    <ReceiptLinks reservation={reservation} />
                    <CancelPickup reservation={reservation} reasons={reasons} onCancelled={onCancelled} />
                </div>
            </section>)}
        </div>
        <section className="reservation-remaining">
            <h3>Medicines still needed</h3>
            {remaining.items.length === 0 ? <p>No remaining medicines in this search.</p>
                : <ul className="reservation-lines">{remaining.items.map((item, index) => <li key={index}>
                    <span>{[item.name, item.strength].filter(Boolean).join(' · ')}</span>
                    <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                </li>)}</ul>}
            {remaining.resumeFromId && <a className="button primary" href={'/read-prescription?continue_from=' + remaining.resumeFromId}>
                Search remaining medicines
            </a>}
        </section>
    </article>;
}
