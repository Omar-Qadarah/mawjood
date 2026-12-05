import { Status } from '../admin/ui';

export default function LinkedPrescriptionReservations({ reservations, remaining }) {
    return <article className="linked-prescription">
        <h2>Linked prescription reservations</h2>
        <div className="linked-prescription-pharmacies">
            {reservations.map(reservation => <section className="linked-prescription-pharmacy" key={reservation.id}>
                <header>
                    <h3>{reservation.pharmacy}</h3>
                    {reservation.status === 'pending' ? <span>Awaiting confirmation</span> : <Status status={reservation.status} />}
                </header>
                <ul className="reservation-lines">
                    {reservation.items.map((item, index) => <li key={index}>
                        <span>{item.medicine_name_snapshot}</span>
                        <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                    </li>)}
                </ul>
                <a className="button secondary" href={'/reserve?reservation=' + reservation.id}>
                    View reservation {reservation.code}
                </a>
            </section>)}
        </div>
        <section className="reservation-remaining">
            <h3>Medicines still needed</h3>
            {remaining.items.length === 0 ? <p>No remaining medicines in this search.</p>
                : <ul className="reservation-lines">{remaining.items.map((item, index) => <li key={index}>
                    <span>{item.name} · {item.strength}</span>
                    <strong>{item.quantity} {item.quantity === 1 ? 'package' : 'packages'}</strong>
                </li>)}</ul>}
            {remaining.resumeFromId && <a className="button primary" href={'/read-prescription?continue_from=' + remaining.resumeFromId}>
                Search remaining medicines
            </a>}
        </section>
    </article>;
}
