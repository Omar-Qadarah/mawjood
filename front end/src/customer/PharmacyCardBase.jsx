import CatalogFrame from './CatalogFrame';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';
import RatingBadge from './RatingBadge';

export default function PharmacyCardBase({ pharmacy, name, language, number, profileUrl, media, children, ...articleProps }) {
    const offer = Boolean(profileUrl);
    const Body = offer ? 'header' : 'div';
    const Location = offer ? 'span' : 'p';
    const title = <bdi>{name}</bdi>;
    return <CatalogFrame className={offer ? 'medicine-pharmacy reference-offer' : 'directory-card pharmacy-directory-card'} {...articleProps}>
        {media}
        <Body className={offer ? 'reference-offer-identity' : 'directory-card-body pharmacy-directory-info'}>
            <div className={offer ? undefined : 'pharmacy-directory-name'}>
                <h3>{offer ? <a className="medicine-profile-link" href={profileUrl} title={name}>{title}</a> : title}</h3>
                <RatingBadge {...{ pharmacy, number, language, name }} reviews={!offer} />
            </div>
            <Location className={offer ? 'medicine-meta' : undefined}>
                <bdi>{cityLabel(pharmacy.city, language)}</bdi>
                {!offer && pharmacy.address && <span className="pharmacy-directory-address">
                    {' · '}<bdi>{pharmacy.address}</bdi>
                </span>}
            </Location>
            {!offer && pharmacy.distance_km != null && <span className="pharmacy-directory-distance">
                {number.format(pharmacy.distance_km)} {language === 'ar' ? 'كم' : 'km'}
            </span>}
            {!offer && <span className="capture-action" aria-hidden="true">{language === 'ar' ? 'عرض الصيدلية' : 'View pharmacy'}</span>}
        </Body>
        {children}
    </CatalogFrame>;
}
