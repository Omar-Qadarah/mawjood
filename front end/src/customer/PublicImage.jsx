import { localPreview } from './directoryImage.js';
import { useState } from 'react';
import { publicImageUrl } from './publicImageUrl.js';

function revealImage(event) {
    const image = event.currentTarget;
    if (!document.hidden && (image.loading === 'lazy' || image.decoding === 'async') && image.fetchPriority !== 'high' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        image.animate?.([{ opacity: 0.55 }, { opacity: 1 }], { id: 'image-reveal', duration: 200, easing: 'ease-out' });
    }
}

export default function PublicImage({ src, maxWidth = 640, onError, ...attributes }) {
    const [failed, setFailed] = useState(null);
    const local = localPreview(src, maxWidth, window.mawjood.settings.directoryImages, window.location.origin, window.devicePixelRatio || 1);
    if (local && failed !== local) {
        return <img onLoad={revealImage} src={local} referrerPolicy="no-referrer" decoding="async" {...attributes}
            onError={() => setFailed(local)} />;
    }
    const cdn = publicImageUrl(src, maxWidth, window.mawjood.settings.publicImages, window.location.origin);
    if (!cdn || failed === cdn) return <img onLoad={revealImage} src={src} onError={onError} {...attributes} />;

    return <img onLoad={revealImage} crossOrigin="anonymous" referrerPolicy="no-referrer" src={cdn}
        onError={() => setFailed(cdn)} {...attributes} />;
}
