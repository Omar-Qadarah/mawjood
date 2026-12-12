import { useState } from 'react';
import { cityLabel } from '../../../src/features/pharmacies/pharmacyData.js';

export default function PharmacyProfileHero({ profile, language }) {
    const [cover, setCover] = useState(profile.coverUrl);
    const ar = language === 'ar';
    const open = profile.openNow === true;
    return <header className="pharmacy-profile-hero" data-cover={Boolean(cover)}>
        <div className="pharmacy-profile-heading">
            <p><bdi>{cityLabel(profile.city, language)}</bdi></p>
            <h1 id="pharmacy-name"><bdi>{profile.name}</bdi></h1>
            {profile.openNow !== null && <span className="pharmacy-profile-open" data-open={open}>
                {open ? (ar ? 'مفتوحة الآن' : 'Open now') : (ar ? 'مغلقة الآن' : 'Closed now')}
            </span>}
        </div>
        <div className="pharmacy-profile-cover">
            {cover ? <img src={cover} alt="" onError={() => setCover(null)} />
                : <span className="reference-mark" aria-hidden="true" />}
        </div>
    </header>;
}
