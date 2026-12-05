export default function ContactPharmacyLink({ reservation }) {
    return reservation.pharmacy_contact_url
        ? <a className="button secondary" href={reservation.pharmacy_contact_url}
            aria-label={'Contact pharmacy for reservation ' + reservation.code}>Contact pharmacy</a>
        : <small className="table-secondary">Contact unavailable</small>;
}
