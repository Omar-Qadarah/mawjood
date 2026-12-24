import { ShareProfile } from './ProfileActions';
import { Favorite } from './Favorites';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import { request } from '../services/laravel';
import { MedicinePackageImage } from './CatalogCard';
import { medicinePackFormatters } from './medicine-pack-format';
import './medicine-profile.css';

export default function MedicineProfilePanel({ imageOrigin, id, language, onBack, onSelect, pharmacyUrl, choosePack }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const { strengthFor, sizeFor } = medicinePackFormatters(language);
    const [result, setResult] = useState(null);
    const [revision, retry] = useState(0);
    const heading = useRef(null);
    const packsHeading = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        request('/medicines/catalog/' + id, { signal: controller.signal })
            .then(response => { if (!controller.signal.aborted) setResult({ item: response.data }); })
            .catch(() => { if (!controller.signal.aborted) setResult({ error: true }); });
        return () => controller.abort();
    }, [id, revision]);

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
    const selected = item?.packs.find(pack => String(pack.id) === String(id));
    const ingredients = item?.ingredients.map(ingredient => ar ? ingredient.name_ar || ingredient.name_en : ingredient.name_en || ingredient.name_ar).join(t('، ', ', '));
    const back = pharmacyUrl ? t('العودة إلى الصيدلية', 'Back to pharmacy') : t('العودة إلى دليل الأدوية', 'Back to medicine directory');

    return <section className="reference-medicine-profile" aria-label={t('تفاصيل الدواء', 'Medicine details')}>
        {pharmacyUrl ? <a className="medicine-profile-control" href={pharmacyUrl}>{back}</a>
            : <button type="button" className="medicine-profile-control" onClick={onBack}>{back}</button>}
        {!result && <Skeleton variant="detail" label={t('جارٍ تحميل الدواء…', 'Loading medicine…')} />}
        {result?.error && <div><Toast error>{t('تعذّر تحميل تفاصيل الدواء.', 'Could not load medicine details.')}</Toast>
            <button type="button" className="medicine-profile-control" onClick={() => { setResult(null); retry(value => value + 1); }}>{t('إعادة المحاولة', 'Try again')}</button></div>}
        {item && <>
            <header className="medicine-profile-hero">
                <div className="medicine-profile-media">
                    <div className="medicine-profile-actions profile-icon-actions">
                        <ShareProfile iconsOnly type="medicine" id={id} name={name} language={language} />
                        <Favorite type="medicine" id={Number(id)} name={name} language={language}
                            names={{ ar: item.name_ar, en: item.name_en }} detail={selected ? specFor(selected) : ''} />
                    </div>
                    <div className="medicine-profile-art">
                        {item.photo_url ? <MedicinePackageImage photo={item.photo_url} loading="eager" onLoad={revealPackage} />
                            : <span className="reference-searched-carton" aria-hidden="true"><strong><bdi>{name}</bdi></strong>
                                <small><bdi>{specFor(selected)}</bdi></small></span>}
                    </div>
                </div>
                <div className="medicine-profile-summary">
                    <h1 ref={heading} tabIndex={-1}><bdi>{name}</bdi></h1>
                    <dl>
                        <div><dt>{t('المادة الفعالة', 'Active ingredient')}</dt><dd><bdi>{ingredients || '—'}</bdi></dd></div>
                        <div><dt>{t('التركيز', 'Strength')}</dt><dd><bdi>{strengthFor(selected) || '—'}</bdi></dd></div>
                        <div><dt>{t('حجم العبوة', 'Pack size')}</dt><dd><bdi>{sizeFor(selected) || '—'}</bdi></dd></div>
                    </dl>
                </div>
            </header>
            <section className="medicine-profile-packs" aria-labelledby="medicine-packs">
                <h2 id="medicine-packs" ref={packsHeading} tabIndex={-1}>{t('العبوات', 'Packs')}</h2>
                {item.packs.map(pack => <article key={pack.id} className="medicine-profile-pack-row" data-selected={pack.id === selected?.id || undefined}>
                    <div>
                        <h3><bdi>{specFor(pack) || name}</bdi></h3>
                        <p>{pack.available ? t('متوفر', 'In stock') : t('غير متوفر', 'Out of stock')}
                            {pack.dispensing_class === 'prescription' && ' · ' + t('بوصفة طبية', 'Prescription only')}</p>
                    </div>
                    <button type="button" className="medicine-profile-control medicine-profile-primary"
                        aria-label={t('عرض التوفر', 'Check availability') + (specFor(pack) ? ' · ' + specFor(pack) : '')}
                        onClick={() => onSelect({ ...pack, name_ar: item.name_ar, name_en: item.name_en }, name)}>
                        {t('عرض التوفر', 'Check availability')}
                    </button>
                </article>)}
            </section>
        </>}
    </section>;
}
