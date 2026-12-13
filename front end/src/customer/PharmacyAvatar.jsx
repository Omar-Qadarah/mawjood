import { useState } from 'react';
import PublicImage from './PublicImage.jsx';

export default function PharmacyAvatar({ name, photo, fallback, deferPhoto = false }) {
    const [failed, setFailed] = useState(false);
    const initials = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase();

    return <span className="medicine-pharmacy-photo" aria-hidden="true">
        {photo && !failed ? <PublicImage maxWidth={192} src={photo} alt="" onError={() => setFailed(true)}
            loading={deferPhoto ? 'lazy' : undefined} decoding="async" fetchPriority={deferPhoto ? 'low' : undefined} /> : fallback ?? initials}
    </span>;
}
