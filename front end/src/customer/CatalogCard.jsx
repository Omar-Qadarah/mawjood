import { laravelSettings } from '../services/laravel.js';
import PublicImage from './PublicImage.jsx';

const packageImage = laravelSettings.packageImage;

export function MedicinePackageImage({ photo, ...attributes }) {
    function usePlaceholder(event) {
        const image = event.currentTarget;
        if (image.getAttribute('src') !== packageImage) image.src = packageImage;
    }

    return <PublicImage maxWidth={960} src={photo || packageImage} onError={usePlaceholder} loading="lazy" alt="" {...attributes} />;
}
