import { laravelSettings } from '../services/laravel.js';
import PublicImage from './PublicImage.jsx';
import { useId, useState } from 'react';
import { Icon } from '../admin/ui';

const arabic = laravelSettings.language === 'ar';
const packageImage = laravelSettings.packageImage;

export function MedicinePackageImage({ photo, ...attributes }) {
    function usePlaceholder(event) {
        const image = event.currentTarget;
        if (image.getAttribute('src') !== packageImage) image.src = packageImage;
    }

    return <PublicImage maxWidth={960} src={photo || packageImage} onError={usePlaceholder} loading="lazy" alt="" {...attributes} />;
}

export default function CatalogCard({ medicine, words, onSelect, listView, actionLabel = words.findPharmacies, href, customAction, extraDetails = [] }) {
    const [flipped, setFlipped] = useState(false);
    const detailsId = useId();
    const name = arabic ? medicine.name_ar || medicine.name_en : medicine.name_en || medicine.name_ar;
    const packSize = medicine.pack_size ? Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '') : '';
    const photo = <div className="medicine-catalog-picture"><MedicinePackageImage photo={medicine.photo_url} width="144" height="100" /></div>;
    const actionAttributes = { className: 'medicine-catalog-find', 'aria-label': actionLabel + ' · ' + name };
    const action = customAction ?? (href ? <a href={href} {...actionAttributes}>{actionLabel}</a>
        : <button type="button" {...actionAttributes} onClick={() => onSelect(medicine.id, name)}>{actionLabel}</button>);

    if (listView) return <article className="medicine-catalog-card">
        {photo}
        <div className="medicine-catalog-copy">
            <h3><bdi>{name}</bdi></h3>
            <p className="medicine-meta">
                <bdi>{medicine.strength_text}</bdi>
                {medicine.strength_text && packSize && ' · '}
                {packSize && <bdi>{packSize}</bdi>}
            </p>
            {action}
        </div>
    </article>;

    return <article className="medicine-catalog-card medicine-catalog-flip" data-flipped={flipped}>
        <div className="medicine-catalog-faces">
            {photo}
            <div id={detailsId} className="medicine-catalog-back" aria-hidden={!flipped}>
                {photo}
                <h3><bdi>{name}</bdi></h3>
                <dl>
                    {[[words.strength, medicine.strength_text], [words.form, medicine.dosage_form], [words.package, packSize], ...extraDetails]
                        .filter(([, value]) => value).map(([label, value]) => <div key={label}>
                            <dt>{label}</dt><dd><bdi>{value}</bdi></dd>
                        </div>)}
                </dl>
            </div>
        </div>
        <button type="button" className="medicine-catalog-toggle" aria-label={(flipped ? words.showPhoto : words.details) + ' · ' + name}
            aria-expanded={flipped} aria-controls={detailsId} onClick={() => setFlipped(current => !current)}>
            <span><Icon name={flipped ? 'viewOff' : 'view'} /></span>
        </button>
        {!flipped && action}
    </article>;
}
