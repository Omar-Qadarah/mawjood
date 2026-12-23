import { useDirectoryPhoto } from './directoryNetwork';
import { Favorite } from './Favorites';
import { memo, useId, useState } from 'react';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';
import { medicinePackFormatters } from './medicine-pack-format';
import { medicineForm } from '../features/admin-medicines/medicineDisplay.js';

function MedicineDirectoryCard({ medicine, language, onOpenMedicine, priority }) {
    const [photoRef, showPhoto] = useDirectoryPhoto(priority);
    const [selectedId, setSelectedId] = useState('');
    const packField = useId();
    const arabic = language === 'ar';
    const nameKey = arabic ? 'name_ar' : 'name_en';
    const name = medicine[nameKey] || medicine.name_en || medicine.name_ar;
    const pack = medicine.packs.find(item => String(item.id) === selectedId) ?? medicine.packs[0];
    const { strengthFor, sizeFor } = medicinePackFormatters(language);
    const availability = new URLSearchParams({ lang: language, search: name, medicine_id: pack.id, radius: 'all', in_stock: '1' });
    const summary = [...new Set(medicine.ingredients.map(item => item[nameKey] || item.name_en || item.name_ar))];
    if (medicine.dosage_form) summary.push(medicineForm(medicine.dosage_form, language));

    return <article className="directory-card">
        <Favorite type="medicine" id={pack.id} name={name} names={{ ar: medicine.name_ar, en: medicine.name_en }} language={language} detail={[strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ')} />
        <div className="directory-photo" ref={photoRef}>
            {showPhoto && <MedicinePackageImage maxWidth={480} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'low'} photo={directoryImage(pack.photo_url)} decoding="async" />}
        </div>
        <div className="directory-card-body">
            <h3><button className="directory-medicine-name" type="button" onClick={event => {
                const photo = event.currentTarget.closest('article')?.querySelector('.directory-photo img');
                onOpenMedicine(pack.id, photo?.complete && photo.naturalWidth ? photo.getBoundingClientRect() : null);
            }}><bdi>{name}</bdi></button></h3>
            {summary.length > 0 && <p>{summary.map((line, index) => <span key={line}>{index > 0 && ' · '}<bdi>{line}</bdi></span>)}</p>}
            <label htmlFor={packField}><span>{arabic ? 'اختر العبوة' : 'Choose a pack'}</span>
                <span className="mobile-pack-value" aria-hidden={medicine.packs.length > 1}><bdi>{[strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ')}</bdi></span>
                <select id={packField} value={pack.id} onChange={event => setSelectedId(event.target.value)}>
                    {medicine.packs.map(item => <option value={item.id} key={item.id}>
                        {[strengthFor(item), sizeFor(item)].filter(Boolean).join(' · ')}
                    </option>)}
                </select>
            </label>
            <a className="directory-action" href={'/search?' + availability}>{arabic ? 'عرض الصيدليات' : 'Show pharmacies'}</a>
        </div>
    </article>;
}

export default memo(MedicineDirectoryCard);
