import { Icon } from '../admin/ui';
import Totals from './ReservationTotals.jsx';
import PharmacyAvatar from './PharmacyAvatar';
import { draftsCopy, language } from './reservationLocale';

export default function BookingSummary({ pharmacy, pharmacyName, review, busy, unavailable, tr, setReview }) {
    return <aside className="panel reservation-panel reservation-booking-card reservation-booking-summary">
        <div className="reservation-summary-content">
            <h2>{draftsCopy.summary}</h2>
            <a className="reservation-booking-location" href={'/pharmacies/' + pharmacy.id + '?lang=' + language}>
                <PharmacyAvatar key={pharmacy.id} name={pharmacyName} photo={pharmacy.photo_url} />
                <span className="reservation-location-details">
                    <span className="table-secondary">{draftsCopy.pickup}</span>
                    <strong><bdi>{pharmacyName}</bdi></strong>
                    {(pharmacy.address || pharmacy.city) && <span className="reservation-location-address"><bdi>{pharmacy.address || pharmacy.city}</bdi></span>}
                </span>
                <Icon name="arrow" size={16} />
            </a>
            {review ? <Totals pricing={review} /> : <p>{draftsCopy.reviewTotal}</p>}
            <p>{draftsCopy.pay}</p>
            <button className="button primary" disabled={busy || unavailable.length > 0}>
                {review ? tr('تأكيد الحجز', 'Confirm reservation') : draftsCopy.total}
            </button>
            {review && <button className="button secondary" type="button" disabled={busy}
                onClick={() => setReview(null)}>{draftsCopy.backToItems}</button>}
        </div>
    </aside>;
}
