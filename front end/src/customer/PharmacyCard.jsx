import { Favorite } from './Favorites';
import { useRef, useState } from 'react';
import { Icon } from '../admin/ui';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';
import { MedicinePackageImage } from './CatalogCard';
import PharmacyAvatar from './PharmacyAvatar';
import { directoryImage } from './directoryImage';
import { pharmacyDirectionsUrl } from './medicine-map-location';
import { arabic, localizedName, words } from './medicineSearchLocale.js';

export function pharmacyProfileUrl(value, medicineId) {
    const url = new URL(value, window.location.origin);
    url.searchParams.set('lang', arabic ? 'ar' : 'en');
    if (medicineId) url.searchParams.set('medicine_id', medicineId);
    return url.pathname + url.search;
}

export default function PharmacyCard({ dedicatedSearch, pharmacy, busy, quantityFor, onAdd, onHighlight, onOpenMap, renderPackages }) {
    const [details, setDetails] = useState(null);
    const dialog = useRef(null);
    const [opened, setOpened] = useState(false);
    function showPackages() {
        onHighlight(null);
        setDetails(null);
        setOpened(true);
        if (!dialog.current.open) dialog.current.showModal();
    }
    const name = localizedName(pharmacy);
    const from = pharmacy.listings.reduce((lowest, item) => !lowest || Number(item.selling_price) < Number(lowest.selling_price) ? item : lowest, null);
    const multiplePacks = dedicatedSearch && pharmacy.listings.length > 1;
    const profileUrl = pharmacyProfileUrl(pharmacy.profile_url, multiplePacks ? null : from?.medicine.id);
    const mapLabel = (arabic ? 'عرض على الخريطة' : 'Show on map') + ' · ' + name;
    const number = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO', { maximumFractionDigits: 1 });
    const actions = <div className="medicine-actions">
        {onOpenMap && <a className="medicine-icon" href={profileUrl} title={words.pharmacyProfile} aria-label={words.pharmacyProfile}><Icon name="pharmacies" /></a>}
        <a className="medicine-icon"
            href={pharmacyDirectionsUrl(pharmacy)} target="_blank" rel="noopener noreferrer"
            title={words.directions} aria-label={words.directions}><Icon name="location" /></a>
        {pharmacy.phone && <a className="medicine-icon" href={'tel:' + pharmacy.phone}
            title={words.call} aria-label={words.call}>
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65"><path d="M6 3h4l2 5-3 2a13 13 0 0 0 5 5l2-3 5 2v4a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3Z"/></svg>
        </a>}
    </div>;
    const packages = !renderPackages && opened && pharmacy.listings.length > 0 && <ul className="medicine-packages">
            {pharmacy.listings.map(listing => {
                const { medicine } = listing;
                const title = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
                const quantity = quantityFor(pharmacy.id, listing.id);
                const full = quantity > 0 && quantity >= listing.available_quantity;
                const shown = details === listing.id;
                const stock = listing.stock_status ?? (listing.available_quantity > 0 ? 'available' : 'unavailable');
                const information = 'medicine-listing-' + listing.id;
                const packSize = medicine.pack_size && Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '');
                return <li key={listing.id}>
                    <div className="medicine-package">
                        <div className="medicine-identity"><MedicinePackageImage photo={directoryImage(medicine.photo_url)} className="medicine-package-photo" width="62" height="47" />
                            <div>
                                <h3>{title}</h3>
                                <p className="medicine-meta">
                                    {medicine.strength_text && <bdi>{medicine.strength_text}</bdi>}
                                    {medicine.strength_text && packSize && ' · '}
                                    {packSize && <bdi>{packSize}</bdi>}
                                </p>
                            </div>
                        </div>
                        <div><strong><bdi>{listing.selling_price} {listing.currency}</bdi></strong><span className={'medicine-stock ' + stock}>{words[stock]}</span></div>
                        <div className="medicine-actions">
                            <Favorite type="medicine" id={medicine.id} name={title} names={{ ar: medicine.name_ar, en: medicine.name_en }} detail={medicine.strength_text} language={arabic ? 'ar' : 'en'} />
                            <button type="button" className="medicine-icon medicine-add" title={full ? words.added : words.add}
                                aria-label={(full ? words.added : words.add) + ' · ' + title} disabled={busy || full || stock === 'unavailable'}
                                onClick={event => {
                                    onAdd(pharmacy.id, name, listing.id, title, listing.available_quantity, event.currentTarget);
                                    dialog.current.close();
                                }}>
                                {full ? words.added : words.add}
                            </button>
                            <button type="button" className="medicine-icon" aria-expanded={shown} aria-controls={information}
                                title={words.details} aria-label={words.details + ' · ' + title}
                                onClick={() => setDetails(shown ? null : listing.id)}><Icon name={shown ? 'viewOff' : 'view'} /></button>
                        </div>
                    </div>
                    <dl id={information} className="medicine-package-details" hidden={!shown}>
                        {[[words.strength, medicine.strength_text], [words.form, medicine.dosage_form], [words.package, packSize]]
                            .filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd><bdi>{value}</bdi></dd></div>)}
                    </dl>
                </li>;
            })}
        </ul>;
    const stocked = pharmacy.listings.some(item => item.available_quantity > 0);
    const Media = onOpenMap ? 'button' : 'a';
    const title = <bdi>{name}</bdi>;
    return <article className="medicine-pharmacy reference-offer" data-offer-id={pharmacy.id} onPointerEnter={() => onHighlight(pharmacy.id)} onPointerLeave={() => onHighlight(null)}>
        <div className="reference-offer-media">
            <PharmacyAvatar name={name} photo={directoryImage(pharmacy.photo_url)} key={pharmacy.photo_url} deferPhoto fallback={<span className="reference-mark" />} />
            <span className="reference-offer-statuses">
                {pharmacy.open_now != null && <span data-positive={pharmacy.open_now || undefined}>{pharmacy.open_now ? words.open : words.closed}</span>}
                {from && <span className="reference-offer-stock" data-positive={stocked || undefined}>{stocked ? words.available : words.unavailable}</span>}
            </span>
            <Media className="reference-offer-media-action" {...(onOpenMap ? {
                type: 'button', 'data-map-pharmacy': pharmacy.id, 'data-map-part': 'image',
                'aria-label': mapLabel, onClick: () => onOpenMap(pharmacy.id),
            } : { href: profileUrl, 'aria-label': words.pharmacyProfile + ' · ' + name })} />
        </div>
        <header className="reference-offer-identity">
            <div><h3>{onOpenMap ? <button type="button" className="medicine-profile-link reference-offer-map-title"
                title={name} aria-label={mapLabel} data-map-pharmacy={pharmacy.id} data-map-part="title"
                onClick={() => onOpenMap(pharmacy.id, 'title')}>{title}</button>
                : <a className="medicine-profile-link" title={name} href={profileUrl}>{title}</a>}</h3>
                <span className="reference-offer-rating">{pharmacy.rating_count > 0
                    ? <bdi>★ {number.format(pharmacy.average_score)} ({number.format(pharmacy.rating_count)})</bdi>
                    : (arabic ? 'لا تقييمات' : 'No reviews')}</span></div>
            <span className="medicine-meta"><bdi>{cityLabel(pharmacy.city, arabic ? 'ar' : 'en')}</bdi></span>
        </header>
        <button type="button" className="reference-offer-packages" aria-haspopup="dialog"
            onClick={showPackages}>
            {multiplePacks && <span className="search-price-prefix">{arabic ? 'ابتداءً من' : 'From'}</span>}
            {from && <strong className="reference-offer-price"><bdi>{new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO', {
                style: 'currency', currency: from.currency, maximumFractionDigits: 3, minimumFractionDigits: 2,
            }).format(Number(from.selling_price))}</bdi></strong>}
            {pharmacy.distance_km !== null && <span>{number.format(pharmacy.distance_km)} {words.km}</span>}
            <Icon name="chevron" size={14} />
            <span className="sr-only">{from ? words.details : (arabic ? 'التفاصيل' : 'Details')}</span>
        </button>
        <dialog ref={dialog} className="reference-dialog offer-dialog" aria-label={name}
            onClose={event => { if (!event.currentTarget.open) setOpened(false); }} onClick={event => {
                if (event.target === event.currentTarget) dialog.current.close();
            }}>
            <div className="offer-dialog-header">
                <div>
                    <h2>{title}</h2>
                    <span className="medicine-meta">{cityLabel(pharmacy.city, arabic ? 'ar' : 'en')}</span>
                </div>
                <button type="button" className="medicine-icon" aria-label={arabic ? 'إغلاق' : 'Close'}
                    onClick={() => dialog.current.close()}>×</button>
            </div>
            <div className="offer-dialog-body">
                <div className="offer-contact"><Favorite type="pharmacy" id={pharmacy.id} name={name} names={{ ar: pharmacy.name_ar, en: pharmacy.name_en }} language={arabic ? 'ar' : 'en'} />{actions}</div>
                {renderPackages && opened ? renderPackages(() => dialog.current.close()) : packages}
            </div>
        </dialog>
    </article>;
}
