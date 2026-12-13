import { useState } from 'react';
import { publicImageUrl } from './publicImageUrl.js';

export default function PublicImage({ src, maxWidth = 640, onError, ...attributes }) {
    const [failed, setFailed] = useState(null);
    const cdn = publicImageUrl(src, maxWidth, window.mawjood.settings.publicImages, window.location.origin);
    if (!cdn || failed === cdn) return <img src={src} onError={onError} {...attributes} />;

    return <img crossOrigin="anonymous" referrerPolicy="no-referrer" src={cdn}
        onError={() => setFailed(cdn)} {...attributes} />;
}
