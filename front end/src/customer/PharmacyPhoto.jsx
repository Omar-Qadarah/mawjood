import { useState } from 'react';
import PublicImage from './PublicImage';
import { directoryImage } from './directoryImage';

export default function PharmacyPhoto({ cover, photo, priority = false }) {
    const [failed, setFailed] = useState([]);
    const source = [cover, photo].find(url => url && !failed.includes(url));
    if (!source) return <span className="reference-mark" aria-hidden="true" />;
    return <PublicImage maxWidth={480} src={directoryImage(source)} alt="" loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'auto' : 'low'} decoding="async" onError={() => setFailed(previous => [...previous, source])} />;
}
