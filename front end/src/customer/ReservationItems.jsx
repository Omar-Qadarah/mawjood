import { laravelSettings } from '../services/laravel';
import { Icon } from '../admin/ui';
import PickupDocumentFields from './PickupDocumentFields';
import { arabic, draftsCopy, displayPrice } from './reservationLocale';

export default function ReservationItems({ review, cart, prescriptionPage, busy, updateCart, tr, reusePickupDocuments,
    pickupDocumentId }) {
    return <div className="reservation-booking-content">
        <section className="panel reservation-panel reservation-booking-card">
            <h2 id="reservation-checkout-title">{review ? draftsCopy.reviewMedicines : draftsCopy.yourMedicines}</h2>
            {cart.some(line => line.partial) && <p>This partial reservation includes only the medicines and quantities shown below.</p>}
            <ul className="reservation-lines reservation-booking-items">{cart.map(({ listing, quantity }, index) => {
                const name = arabic ? listing.medicine.name_ar || listing.medicine.name_en : listing.medicine.name_en;
                return <li key={listing.id}>
                    <div className="reservation-booking-product">
                        <img width="64" height="64" alt="" src={listing.medicine.photo_url || laravelSettings.packageImage} />
                        <div>
                            <strong><bdi>{name}</bdi></strong>
                            <small className="table-secondary">
                                {[listing.medicine.strength_text, listing.medicine.dosage_form,
                                    listing.medicine.pack_size && listing.medicine.pack_unit
                                    && Number(listing.medicine.pack_size) + ' ' + listing.medicine.pack_unit].filter(Boolean).join(' · ')}
                            </small>
                            <small className="table-secondary"><bdi>{listing.currency} {displayPrice(listing.selling_price)}</bdi> {draftsCopy.each}</small>
                        </div>
                    </div>
                    <div className="reservation-line-controls">
                        {(review || prescriptionPage) ? <span className="reservation-line-quantity-readonly">{draftsCopy.quantity} {quantity}</span> : <>
                            <input className="reservation-line-quantity" type="number" min="1" max={listing.available_quantity}
                                aria-label={draftsCopy.quantity + ' · ' + name} required value={quantity}
                                disabled={busy} onChange={(event) => updateCart(cart.map((line, i) => i === index
                                    ? { ...line, quantity: event.target.value } : line))} />
                            <button className="button secondary destructive-action reservation-line-remove" type="button" disabled={busy}
                                title={draftsCopy.remove} aria-label={draftsCopy.remove + ' · ' + name}
                                onClick={() => updateCart(cart.filter((_, i) => i !== index))}><Icon name="delete" /></button>
                        </>}
                        <strong className="reservation-line-total">
                            <span className="sr-only">{draftsCopy.lineTotal} · </span>
                            <bdi>{listing.currency} {displayPrice(listing.selling_price, quantity)}</bdi>
                        </strong>
                    </div>
                </li>;
            })}</ul>
            {prescriptionPage && !review && <button className="button secondary" type="button" disabled={busy}
                onClick={() => updateCart([])}>{tr('تغيير الصيدلية', 'Clear pharmacy selection')}</button>}
        </section>
        {review?.pickup_documents_required && <section className="panel reservation-panel reservation-booking-card">
            {reusePickupDocuments || pickupDocumentId
                ? <>
                    <h2>{arabic ? 'مستندات الاستلام' : 'Pickup documents'}</h2>
                    <p>{arabic ? 'مستندات الاستلام جاهزة. أحضر الأصلين عند استلام الحجز.' : 'Pickup documents are ready. Bring both originals when you collect the reservation.'}</p>
                </>
                : <PickupDocumentFields busy={busy} />}
        </section>}
    </div>;
}
