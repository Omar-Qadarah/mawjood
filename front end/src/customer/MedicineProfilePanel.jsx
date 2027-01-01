import MedicineGuide from './MedicineGuide';
import MedicineShelves from './MedicineShelves';
import { medicineForm, medicinePolicy } from '../features/admin-medicines/medicineDisplay';
import { ShareProfile } from './ProfileActions';
import { Favorite } from './Favorites';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import { request } from '../services/laravel';
import { MedicinePackageImage } from './CatalogCard';
import { medicinePackFormatters } from './medicine-pack-format';
import './medicine-profile.css';
import './medicine-guide.css';

export default function MedicineProfilePanel({ takeDetail, imageOrigin, id, language, onSelect, choosePack }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const { strengthFor, sizeFor } = medicinePackFormatters(language);
    const [result, setResult] = useState(null);
    const [revision, retry] = useState(0);
    const [packId, setPackId] = useState(id);
    const heading = useRef(null);
    const packsHeading = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        const read = takeDetail?.(id, controller.signal) ?? request('/medicines/catalog/' + id, { signal: controller.signal });
        read
            .then(response => { if (!controller.signal.aborted) setResult({ item: response.data }); })
            .catch(() => { if (!controller.signal.aborted) setResult({ error: true }); });
        return () => controller.abort();
    }, [id, revision, takeDetail]);

    const item = result?.item;
    useEffect(() => {
        if (!item) return;
        const target = choosePack ? packsHeading.current : heading.current;
        target?.focus({ preventScroll: true });
        if (choosePack) target?.scrollIntoView({ block: 'nearest' });
    }, [item, choosePack]);

    function revealPackage(event) {
        const origin = imageOrigin?.current;
        if (!origin || String(origin.id) !== String(id)) return;
        imageOrigin.current = null;
        if (document.hidden || performance.now() - origin.at > 1500 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const art = event.currentTarget.parentElement;
        const dest = art.getBoundingClientRect();
        const from = origin.rect;
        if (!dest.width || !dest.height || from.bottom <= 0 || from.top >= innerHeight || dest.top >= innerHeight) return;
        const dx = from.left + from.width / 2 - dest.left - dest.width / 2;
        const dy = from.top + from.height / 2 - dest.top - dest.height / 2;
        const scale = Math.min(1, from.width / dest.width, from.height / dest.height);
        art.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')', opacity: .55 },
            { transform: 'none', opacity: 1 }], { id: 'package-details', duration: 280, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }

    const specFor = pack => [strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ');
    const name = item && (ar ? item.name_ar || item.name_en : item.name_en || item.name_ar);
    const selected = item?.packs.find(pack => String(pack.id) === String(packId)) ?? item?.packs[0];
    const photo = selected?.photo_url ?? (String(selected?.id) === String(id) ? item?.photo_url : null);
    const route = selected?.route === 'oromucosal' ? t('داخل الفم', 'Oromucosal') : medicinePolicy(selected?.route, language);
    const form = [medicineForm(selected?.dosage_form, language), route].filter(Boolean).join(' · ');
    const ingredients = (selected?.ingredients ?? item?.ingredients)?.map(ingredient => ar ? ingredient.name_ar || ingredient.name_en : ingredient.name_en || ingredient.name_ar).join(t('، ', ', '));
    return <section className="reference-medicine-profile" aria-label={t('تفاصيل الدواء', 'Medicine details')}>
        {!result && <Skeleton variant="detail" label={t('جارٍ تحميل الدواء…', 'Loading medicine…')} />}
        {result?.error && <div><Toast error>{t('تعذّر تحميل تفاصيل الدواء.', 'Could not load medicine details.')}</Toast>
            <button type="button" className="medicine-profile-control" onClick={() => { setResult(null); retry(value => value + 1); }}>{t('إعادة المحاولة', 'Try again')}</button></div>}
        {selected && <>
            <div className="medicine-profile-info">
                <header className="medicine-profile-hero">
                    <div className="medicine-profile-art">
                        {photo ? <MedicinePackageImage key={photo} photo={photo} maxWidth={640} fetchPriority="high" loading="eager" onLoad={revealPackage} />
                            : <span className="reference-searched-carton" aria-hidden="true"><strong><bdi>{name}</bdi></strong>
                                <small><bdi>{specFor(selected)}</bdi></small></span>}
                    </div>
                    <div className="profile-icon-actions" key={selected.id}>
                        <ShareProfile pack={selected} iconsOnly type="medicine" id={selected.id} name={name} language={language} />
                        <Favorite type="medicine" id={Number(selected.id)} name={name} language={language}
                                names={{ ar: item.name_ar, en: item.name_en }} detail={specFor(selected)} />
                    </div>
                </header>
                <div className="medicine-profile-summary">
                    <h1 ref={heading} tabIndex={-1}><bdi>{name}</bdi>
                        {ar && item.name_en !== name && <small dir="ltr">{item.name_en}</small>}
                    </h1>
                    <p><bdi>{ingredients || selected['generic_name_' + language] || selected.generic_name_en}</bdi></p>
                    <dl aria-live="polite">
                        <div><dt>{t('التركيز', 'Strength')}</dt><dd><bdi>{strengthFor(selected) || '—'}</bdi></dd></div>
                        <div><dt>{t('الشكل الدوائي', 'Dosage form')}</dt><dd>{form || '—'}</dd></div>
                        <div><dt>{t('الشركة المصنّعة', 'Manufacturer')}</dt><dd><bdi>{selected.manufacturer_name || '—'}</bdi></dd></div>
                        <div><dt>{t('الصرف', 'Dispensing')}</dt><dd>{selected.dispensing_class === 'prescription'
                            ? t('بوصفة طبية', 'Prescription only') : medicinePolicy(selected.dispensing_class, language) || '—'}</dd></div>
                    </dl>
                    <section className="medicine-profile-packs" aria-labelledby="medicine-packs">
                        <h2 id="medicine-packs" ref={packsHeading} tabIndex={-1}>
                            {t('اختر العبوة', 'Select a pack')}
                        </h2>
                        <div className="pack-options">{item.packs.map(pack => <label key={pack.id} className="medicine-profile-pack-row">
                            <input type="radio" name="medicine-pack" value={pack.id} checked={pack.id === selected.id}
                                onChange={() => setPackId(pack.id)} />
                            <span><strong><bdi>{sizeFor(pack) || name}</bdi></strong>
                                <small>{pack.available ? t('متوفر', 'In stock') : t('غير متوفر', 'Out of stock')}
                                    {pack.dispensing_class === 'prescription' && ' · ' + t('بوصفة طبية', 'Prescription only')}</small>
                            </span>
                            {pack.strength_text !== selected.strength_text && <bdi>{strengthFor(pack)}</bdi>}
                        </label>)}</div>
                        <div className="pack-buy">
                            <div><small>{t('السعر المسجّل', 'Listed price')}</small><strong>{selected.official_price == null ? t('لدى الصيدلية', 'Ask pharmacy') : new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO', {style: 'currency', currency: selected.currency || 'JOD'}).format(selected.official_price)}</strong></div>
                            <button type="button" className="medicine-profile-control medicine-profile-primary"
                                onClick={() => onSelect({ ...selected, name_ar: item.name_ar, name_en: item.name_en }, name)}>
                                <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                    <path d="M12 22S4 14 4 9a8 8 0 1 1 16 0Q20 14 12 22Z" /><circle cx="12" cy="9" r="3" />
                                </svg>
                                {t('عرض الصيدليات', 'Show pharmacies')}
                            </button>
                        </div>
                    </section>
                </div>
            </div>
            <MedicineGuide key={selected.id} pack={selected} language={language} t={t}
                summary={[name, ingredients, specFor(selected), form].filter(Boolean).join(' · ')} />
            <MedicineShelves key={packId} packs={item.packs} id={selected.id} language={language} t={t} />
        </>}
    </section>;
}
