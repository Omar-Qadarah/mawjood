import { ShareProfile } from './ProfileActions';
import { Favorite } from './Favorites';
import { useState } from 'react';
import PublicImage from './PublicImage.jsx';
import { cityLabel } from '../features/pharmacies/pharmacyData.js';

export default function PharmacyProfileHero({ profile, language }) {
    const [cover, setCover] = useState(profile.coverUrl);
    const ar = language === 'ar';
    const open = profile.openNow === true;
    return <header className="pharmacy-profile-hero" data-cover={Boolean(cover)}>
        <div className="pharmacy-profile-heading">
            <p><bdi>{cityLabel(profile.city, language)}</bdi></p>
            <h1 id="pharmacy-name"><bdi>{profile.name}</bdi></h1>
            <ShareProfile type="pharmacy" id={profile.id} name={profile.name} language={language} />
            <Favorite type="pharmacy" id={profile.id} name={profile.name} language={language} />
            {profile.openNow !== null && <span className="pharmacy-profile-open" data-open={open}>
                {open ? (ar ? 'مفتوحة الآن' : 'Open now') : (ar ? 'مغلقة الآن' : 'Closed now')}
            </span>}
        </div>
        <div className="pharmacy-profile-cover">
            {cover ? <PublicImage maxWidth={1440} src={cover} alt="" onError={() => setCover(null)} />
                : <span className="reference-mark" aria-hidden="true" />}
        </div>
    </header>;
}
