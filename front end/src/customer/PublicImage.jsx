import { localPreview } from './directoryImage.js';
import { useState } from 'react';
import { publicImageUrl } from './publicImageUrl.js';

const pendingReveals = new Set();
function revealVisible() {
    const visible = [...pendingReveals].filter(image => {
        if (!image.isConnected) return false;
        const bounds = image.getBoundingClientRect();
        return bounds.top < innerHeight && bounds.bottom > 0 && bounds.width;
    });
    pendingReveals.clear();
    for (const image of visible) {
        image.animate?.([{ opacity: .35, scale: .985 }, { opacity: 1, scale: 1 }],
            { id: 'image-reveal', duration: 220, easing: 'ease-out' });
    }
}

function revealImage(event) {
    const image = event.currentTarget;
    if (!document.hidden && (image.loading === 'lazy' || image.decoding === 'async') && image.fetchPriority !== 'high' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (!pendingReveals.size) requestAnimationFrame(revealVisible);
        pendingReveals.add(image);
    }
}

export default function PublicImage({ src, maxWidth = 640, onError, ...attributes }) {
    const [failedLocal, setFailedLocal] = useState(null);
    const [failedCdn, setFailedCdn] = useState(null);
    const local = localPreview(src, maxWidth, window.mawjood.settings.directoryImages, window.location.origin, window.devicePixelRatio || 1);
    if (local && failedLocal !== local) {
        return <img onLoad={revealImage} src={local} referrerPolicy="no-referrer" decoding="async" {...attributes}
            onError={() => setFailedLocal(local)} />;
    }
    const cdn = publicImageUrl(src, maxWidth, window.mawjood.settings.publicImages, window.location.origin);
    if (!cdn || failedCdn === cdn) return <img onLoad={revealImage} src={src} onError={onError} {...attributes} />;

    return <img onLoad={revealImage} crossOrigin="anonymous" referrerPolicy="no-referrer" src={cdn}
        onError={() => setFailedCdn(cdn)} {...attributes} />;
}
