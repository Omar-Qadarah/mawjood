import PharmacyCardBase from './PharmacyCardBase';
import CardMedia from './CardMedia';
import { memo, useState } from 'react';
import PublicImage from './PublicImage.jsx';
import { directoryImage } from './directoryImage';

function PharmacyDirectoryCard({ pharmacy, language, number, priority }) {
    const [failed, setFailed] = useState([]);
    const ar = language === 'ar';
    const name = pharmacy['name_' + language] || pharmacy.name_en || pharmacy.name_ar;
    const photo = [pharmacy.cover_url, pharmacy.photo_url].find(url => url && !failed.includes(url));

    return <PharmacyCardBase {...{ pharmacy, name, language, number }} media={
        <CardMedia priority={priority} favorite={{ type: 'pharmacy', id: pharmacy.id, name, language, names: { ar: pharmacy.name_ar, en: pharmacy.name_en } }}
            link={<a className="pharmacy-directory-open" href={pharmacy.profile_url}
                aria-label={(ar ? 'عرض تفاصيل الصيدلية' : 'View pharmacy details') + ' · ' + name} />}
            badge={pharmacy.open_now !== null && <span className="pharmacy-directory-hours" data-open={pharmacy.open_now || undefined}>
                {pharmacy.open_now ? (ar ? 'مفتوح الآن' : 'Open now') : (ar ? 'مغلق الآن' : 'Closed now')}
            </span>}>
            {photo ? <PublicImage maxWidth={480} src={directoryImage(photo)} alt="" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'auto' : 'low'} decoding="async"
                onError={() => setFailed(previous => [...previous, photo])} />
                : <span className="reference-mark" aria-hidden="true" />}
        </CardMedia>
    } />;
}

export default memo(PharmacyDirectoryCard);
