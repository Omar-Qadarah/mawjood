import CatalogFrame from './CatalogFrame';
import { useState } from 'react';
import MedicinePicker from './MedicinePicker';
import { medicineForm } from '../features/admin-medicines/medicineDisplay.js';
import { MedicinePackageImage } from './CatalogCard';
import { directoryImage } from './directoryImage';
import { medicinePackFormatters } from './medicine-pack-format';

export default function SearchMedicineMatches({ fetchResults, matches, queryKey, selectedId, onPick, desktop, preferredPack, onLoaded, arabic }) {
    const [open, setOpen] = useState(false);
    const t = (ar, en) => arabic ? ar : en;
    const format = new Intl.NumberFormat(t('ar-JO', 'en-JO')).format;
    const { strengthFor, sizeFor } = medicinePackFormatters(t('ar', 'en'));
    const name = item => arabic ? item.name_ar || item.name_en : item.name_en || item.name_ar;
    const { data, total } = matches;
    const limit = desktop ? 4 : Math.max(2, Math.min(6, data.length));
    const preview = data.slice(0, limit);
    if (selectedId && String(preferredPack?.id) === selectedId && !preview.some(pack => String(pack.id) === selectedId)) {
        preview.splice(limit - 1, 1, preferredPack);
    }

    const showMore = total > limit && <button type="button" className="search-pack-reset picker-open" aria-haspopup="dialog"
        onClick={() => setOpen(true)}>
        {t('عرض جميع الأدوية', 'View all medicines')} ({format(total)})
    </button>;

    return <section className="search-matches" aria-labelledby="search-matches-title">
        <header>
            <h2 id="search-matches-title">{t('الأدوية المطابقة', 'Matching medicines')} <span>({format(total)})</span></h2>
            {selectedId && <button type="button" className="search-pack-reset" onClick={() => onPick(null)}>
                {t('عرض الكل', 'Show all')}
            </button>}
            {desktop && showMore}
        </header>
        <div className="search-pack-grid">
            {preview.map(pack => {
                const selected = selectedId === String(pack.id);
                const ingredients = pack.ingredients.map(name).filter(Boolean).join(t('، ', ', '));
                const details = [medicineForm(pack.dosage_form, t('ar', 'en')), strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ');
                return <CatalogFrame key={pack.id} className="capture-match">
                    <button type="button" className="search-pack-choice" aria-pressed={selected}
                        onClick={() => onPick(selected ? null : pack)}
                        aria-label={[selected ? t('إلغاء اختيار', 'Deselect') : t('عرض صيدليات', 'Show pharmacies for'), name(pack), details].filter(Boolean).join(' · ')}>
                        <span className="capture-media"><MedicinePackageImage maxWidth={240} photo={directoryImage(pack.photo_url)} width="70" height="68" decoding="async" /></span>
                        <span className="search-pack-info">
                            <strong><bdi>{name(pack)}</bdi></strong>
                            {ingredients && <small><bdi>{ingredients}</bdi></small>}
                            {details && <bdi>{details}</bdi>}
                        </span>
                        <span className="search-pack-mark" aria-hidden="true">{selected ? '✓' : ''}</span>
                    </button>
                </CatalogFrame>;
            })}
        </div>
        {!desktop && showMore}
        {open && <MedicinePicker fetchResults={fetchResults} matches={matches} {...{ queryKey, arabic, selectedId, onPick }}
            onLoaded={onLoaded} onClose={() => setOpen(false)} />}
    </section>;
}
