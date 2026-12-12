import { Icon } from '../admin/ui';
import { arabic, language } from './reservationLocale';

export default function ContactPharmacyLink({ reservation }) {
    const label = arabic ? 'تواصل مع الصيدلية' : 'Contact pharmacy';
    return reservation.pharmacy_contact_url
        ? <a className="button secondary" href={reservation.pharmacy_contact_url + '?lang=' + language}
            aria-label={label + ' · ' + reservation.code}><Icon name="pharmacies" />{label}</a>
        : <small className="table-secondary">{arabic ? 'التواصل غير متاح' : 'Contact unavailable'}</small>;
}
