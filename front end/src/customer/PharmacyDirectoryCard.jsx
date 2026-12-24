import { useDirectoryPhoto } from './directoryNetwork';
import { Favorite } from './Favorites';
import { memo, useState } from 'react';
import PublicImage from './PublicImage.jsx';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';
import { directoryImage } from './directoryImage';

function PharmacyDirectoryCard({ pharmacy, language, number, priority }) {
    const [photoRef, showPhoto] = useDirectoryPhoto(priority);
    const [failed, setFailed] = useState([]);
    const ar = language === 'ar';
    const name = pharmacy['name_' + language] || pharmacy.name_en || pharmacy.name_ar;
    const photo = [pharmacy.cover_url, pharmacy.photo_url].find(url => url && !failed.includes(url));
    const rating = pharmacy.rating_count > 0
        ? <bdi>★ {number.format(pharmacy.average_score)} ({number.format(pharmacy.rating_count)})</bdi>
        : ar ? 'لا تقييمات' : 'No reviews';

    return <article className="directory-card pharmacy-directory-card">
        <Favorite type="pharmacy" id={pharmacy.id} name={name} names={{ ar: pharmacy.name_ar, en: pharmacy.name_en }} language={language} />
        <a className="pharmacy-directory-open" href={pharmacy.profile_url}
            aria-label={(ar ? 'عرض تفاصيل الصيدلية' : 'View pharmacy details') + ' · ' + name} />
        <div className="directory-photo" ref={photoRef}>
            {showPhoto && (photo ? <PublicImage maxWidth={480} src={directoryImage(photo)} alt="" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'auto' : 'low'} decoding="async"
                onError={() => setFailed(previous => [...previous, photo])} />
                : <span className="reference-mark" aria-hidden="true" />)}
            {pharmacy.open_now !== null && <span className="pharmacy-directory-hours" data-open={pharmacy.open_now || undefined}>
                {pharmacy.open_now ? (ar ? 'مفتوح الآن' : 'Open now') : (ar ? 'مغلق الآن' : 'Closed now')}
            </span>}
        </div>
        <div className="directory-card-body pharmacy-directory-info">
            <div className="pharmacy-directory-name">
                <h3><bdi>{name}</bdi></h3>
                <a className="pharmacy-directory-rating" href={pharmacy.profile_url + '#profile-reviews-title'}
                    aria-label={(ar ? 'تقييمات' : 'Reviews for') + ' ' + name}
                    title={(ar ? 'تقييمات' : 'Reviews for') + ' ' + name}>
                    {rating}
                </a>
            </div>
            <p><bdi>{cityLabel(pharmacy.city, language)}</bdi>{pharmacy.address && <span className="pharmacy-directory-address">
                {' · '}<bdi>{pharmacy.address}</bdi>
            </span>}</p>
            {pharmacy.distance_km != null && <span className="pharmacy-directory-distance">
                {number.format(pharmacy.distance_km)} {ar ? 'كم' : 'km'}
            </span>}
        </div>
    </article>;
}

export default memo(PharmacyDirectoryCard);
