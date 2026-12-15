import { localPreview } from './directoryImage.js';
import { useState } from 'react';
import { publicImageUrl } from './publicImageUrl.js';

export default function PublicImage({ src, maxWidth = 640, onError, ...attributes }) {
    const [failed, setFailed] = useState(null);
    const local = localPreview(src, maxWidth, window.mawjood.settings.directoryImages, window.location.origin, window.devicePixelRatio || 1);
    if (local && failed !== local) {
        return <img src={local} referrerPolicy="no-referrer" decoding="async" {...attributes}
            onError={() => setFailed(local)} />;
    }
    const cdn = publicImageUrl(src, maxWidth, window.mawjood.settings.publicImages, window.location.origin);
    if (!cdn || failed === cdn) return <img src={src} onError={onError} {...attributes} />;

    return <img crossOrigin="anonymous" referrerPolicy="no-referrer" src={cdn}
        onError={() => setFailed(cdn)} {...attributes} />;
}
