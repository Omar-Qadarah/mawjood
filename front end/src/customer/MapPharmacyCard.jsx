import { useState } from 'react';
import { insurerDisplayName } from '../features/admin-insurance/insurerNames';
import PublicImage from './PublicImage.jsx';
import { Icon } from '../admin/ui';
import { pharmacyDirectionsUrl } from './medicine-map-location';
import { directoryImage } from './directoryImage';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';

function PharmacyPhoto({ pharmacy, name }) {
    const [failed, setFailed] = useState(false);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();
    return <span className="medicine-pharmacy-photo" aria-hidden="true">
        {pharmacy.photo_url && !failed ? <PublicImage maxWidth={192} src={directoryImage(pharmacy.photo_url)} alt="" decoding="async" onError={() => setFailed(true)} /> : initials}
    </span>;
}

export default function MapPharmacyCard({ pharmacy, anchor, hoverTimer, delayClose, pinned, closeDetails, words, selection,
    focusPharmacy, localizedName, ar }) {
    return <div className={'medicine-map-popup' + (anchor.below ? ' popup-below' : '')}
        style={{ '--anchor-x': anchor.x + 'px', '--anchor-y': anchor.y + 'px' }}
        onPointerEnter={() => window.clearTimeout(hoverTimer.current)} onPointerLeave={delayClose}
        onFocus={() => { window.clearTimeout(hoverTimer.current); pinned.current = true; }}
        onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeDetails(true); } }}>
        <button type="button" className="medicine-icon medicine-map-close" aria-label={words.closeDetails}
            onClick={() => closeDetails(true)}><Icon name="close" size={16} /></button>
        {selection.pharmacies.length > 1 && <label className="medicine-map-pharmacy-select">{words.choosePharmacy}
            <select value={pharmacy.id} onChange={event => {
                const item = selection.pharmacies.find(entry => entry.id === Number(event.target.value));
                if (item) focusPharmacy.current?.(item, selection.pharmacies);
            }}>
                {selection.pharmacies.map(item => <option key={item.id} value={item.id}>{localizedName(item)}</option>)}
            </select>
        </label>}
        <div className="medicine-map-pharmacy">
            <PharmacyPhoto key={pharmacy.id} pharmacy={pharmacy} name={localizedName(pharmacy)} />
            <div>
                <a href={pharmacy.profile_url}><strong><bdi>{localizedName(pharmacy)}</bdi></strong></a>
                <p className="medicine-meta">{cityLabel(pharmacy.city, ar ? 'ar' : 'en')}{pharmacy.distance_km !== null && <> · {pharmacy.distance_km} {words.km}</>}</p>
                {pharmacy.open_now !== null && <p className="medicine-meta">{pharmacy.open_now ? words.open : words.closed}</p>}
            </div>
        </div>
        {pharmacy.insurance_companies?.length > 0 && <p className="medicine-meta">
            {pharmacy.insurance_companies.map(insurer => insurerDisplayName(insurer, ar ? 'ar' : 'en')).join(' · ')}
        </p>}
        <p className="medicine-map-medicines">{pharmacy.medicines?.map(localizedName).join(' · ')}</p>
        <a className="button primary" href={pharmacyDirectionsUrl(pharmacy)} target="_blank" rel="noopener noreferrer">
            <Icon name="location" size={16} />{words.directions}
        </a>
    </div>;
}
