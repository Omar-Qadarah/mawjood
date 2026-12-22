import { Favorite } from './Favorites';
import { MedicinePackageImage } from './CatalogCard';

export default function PharmacyInventoryCard({ medicine, language, profile, draft, searchUrl, featured = false }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const name = (ar && medicine.name_ar) || medicine.name_en || medicine.name_ar;
    const spec = [medicine.strength_text, medicine.pack_size ? Number(medicine.pack_size) + ' ' + (medicine.pack_unit ?? '') : '']
        .filter(Boolean).join(' · ');
    const available = medicine.available_quantity > 0 && Boolean(medicine.listing_id);
    const full = available && draft.quantityFor(profile.id, medicine.listing_id) >= medicine.available_quantity;
    const price = medicine.selling_price === null ? null : new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', {
        style: 'currency', currency: medicine.currency || 'JOD', minimumFractionDigits: 2, maximumFractionDigits: 3,
    }).format(Number(medicine.selling_price));
    const detailsUrl = searchUrl + '&catalog_item=' + medicine.id + '&from_pharmacy=' + profile.id;
    return <article className="pharmacy-inventory-card" data-featured={featured || undefined}>
        {!featured && <a className="pharmacy-inventory-media" href={detailsUrl}
            aria-label={t('تفاصيل الدواء', 'Medicine details') + ' · ' + name}>
            {medicine.photo_url ? <MedicinePackageImage photo={medicine.photo_url} />
                : <span className="reference-searched-carton" aria-hidden="true"><strong><bdi>{name}</bdi></strong><small><bdi>{spec}</bdi></small></span>}
        </a>}
        <div className="pharmacy-inventory-card-body">
            <Favorite type="medicine" id={medicine.id} name={name} names={{ ar: medicine.name_ar, en: medicine.name_en }} detail={spec} language={language} />
            {featured && <small>{t('العبوة التي اخترتها', 'Your selected pack')}</small>}
            <h3><a href={detailsUrl}><bdi>{name}</bdi></a></h3>
            <p><bdi>{spec}</bdi></p>
            <div className="pharmacy-inventory-badges">
                <span data-available={available}>{available ? t('متوفر', 'In stock') : t('غير متوفر', 'Out of stock')}</span>
                {medicine.dispensing_class === 'prescription' && <span>{t('بوصفة طبية', 'Prescription only')}</span>}
            </div>
            {price && <strong><bdi>{price}</bdi></strong>}
            <button type="button" className="pharmacy-profile-primary" disabled={!available || full}
                onClick={event => draft.add(profile.id, profile.name, medicine.listing_id, name, medicine.available_quantity, event.currentTarget)}>
                {full ? t('تمت الإضافة', 'Added') : t('احجز للاستلام', 'Reserve for pickup')}
            </button>
        </div>
    </article>;
}
