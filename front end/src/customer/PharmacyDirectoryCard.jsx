import PharmacyPhoto from './PharmacyPhoto';
import PharmacyCardBase from './PharmacyCardBase';
import CardMedia from './CardMedia';
import { memo } from 'react';

function PharmacyDirectoryCard({ pharmacy, language, number, priority }) {
    const ar = language === 'ar';
    const name = pharmacy['name_' + language] || pharmacy.name_en || pharmacy.name_ar;

    return <PharmacyCardBase {...{ pharmacy, name, language, number }} media={
        <CardMedia priority={priority} favorite={{ type: 'pharmacy', id: pharmacy.id, name, language, names: { ar: pharmacy.name_ar, en: pharmacy.name_en } }}
            link={<a className="pharmacy-directory-open" href={pharmacy.profile_url}
                aria-label={(ar ? 'عرض تفاصيل الصيدلية' : 'View pharmacy details') + ' · ' + name} />}
            badge={pharmacy.open_now !== null && <span className="pharmacy-directory-hours" data-open={pharmacy.open_now || undefined}>
                {pharmacy.open_now ? (ar ? 'مفتوح الآن' : 'Open now') : (ar ? 'مغلق الآن' : 'Closed now')}
            </span>}>
            <PharmacyPhoto cover={pharmacy.cover_url} photo={pharmacy.photo_url} priority={priority} />
        </CardMedia>
    } />;
}

export default memo(PharmacyDirectoryCard);
