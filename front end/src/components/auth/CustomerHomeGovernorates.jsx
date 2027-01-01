import Skeleton from '../Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import PublicImage from '../../customer/PublicImage.jsx';
import { directoryImage } from '../../customer/directoryImage';

const compactViewport = '(max-width: 809px)';
const cardsPerPage = 6;

export default function CustomerHomeGovernorates({ language, governorates, active, onSelect, loading }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const [page, setPage] = useState(0);
    const [compact, setCompact] = useState(() => window.matchMedia(compactViewport).matches);
    const gallery = useRef(null);
    const [loadPhotos, setLoadPhotos] = useState(false);
    const start = page * cardsPerPage;
    const visible = compact ? governorates : governorates.slice(start, start + cardsPerPage);
    const format = new Intl.NumberFormat(ar ? 'ar-JO' : 'en');
    const hasRatings = governorates.some(item => item.pharmacy?.rating_count > 0);

    useEffect(() => {
        const viewport = window.matchMedia(compactViewport);
        const resize = () => setCompact(viewport.matches);
        viewport.addEventListener('change', resize);
        return () => viewport.removeEventListener('change', resize);
    }, []);
    useEffect(() => {
        if (!gallery.current || loadPhotos) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setLoadPhotos(true);
            observer.disconnect();
        });
        observer.observe(gallery.current);
        return () => observer.disconnect();
    }, [loadPhotos, visible.length]);

    return <section className="reference-landing-cards" aria-labelledby="home-city-title">
        <div className="reference-landing-heading"><div><h2 id="home-city-title">{hasRatings
            ? t('الصيدليات الأعلى تقييمًا', 'Top-rated pharmacies') : t('صيدليات المحافظات', 'Pharmacies by governorate')}</h2>
            <p>{t('صيدلية من كل محافظة. تُقدّم الصيدلية الأعلى تقييمًا عند توفّر تقييمات.', 'One pharmacy per governorate. The highest-rated pharmacy is shown when ratings are available.')}</p>
        </div><a className="reference-landing-action" href={'/pharmacy-directory?lang=' + language}><span className="city-find">{t('البحث عن صيدلية', 'Find a pharmacy')}</span><span className="city-all">{t('عرض الكل', 'View all')}</span></a></div>
        {governorates.length > cardsPerPage && !compact && <div className="reference-city-pages">
            <button type="button" className="reference-landing-action" disabled={page === 0}
                onClick={() => setPage(page - 1)}>{t('السابق', 'Previous')}</button>
            <span aria-live="polite"><bdi>{format.format(start + 1)}–{format.format(Math.min(start + cardsPerPage, governorates.length))}</bdi>{' '}
                {t('من', 'of')} {format.format(governorates.length)}</span>
            <button type="button" className="reference-landing-action" disabled={start + cardsPerPage >= governorates.length}
                onClick={() => setPage(page + 1)}>{t('التالي', 'Next')}</button>
        </div>}
        {loading && <div className="reference-city-deck mw-loading-shelf">
            <Skeleton variant="product" count={compact ? 2 : cardsPerPage} />
        </div>}
        {visible.length > 0 && <div ref={gallery} className="reference-city-deck">
            {visible.map((governorate, index) => {
                const leading = compact && index < 2;
                const name = ar ? governorate.name_ar : governorate.name_en;
                const pharmacy = governorate.pharmacy;
                const pharmacyName = pharmacy && (ar ? pharmacy.name_ar || pharmacy.name_en : pharmacy.name_en || pharmacy.name_ar);
                const Card = pharmacy ? 'a' : 'button';
                const action = pharmacy ? { href: pharmacy.url + '?lang=' + language }
                    : { type: 'button', 'aria-pressed': active === governorate.id, onClick: () => onSelect(governorate.id) };
                return <Card className="reference-city-card" key={governorate.id} {...action}>
                    {(leading || loadPhotos) && governorate.photo_url && <PublicImage maxWidth={480} src={directoryImage(governorate.photo_url)} alt="" loading={leading ? "eager" : "lazy"} decoding="async" fetchPriority={leading ? "auto" : "low"} />}
                    <span className="reference-city-detail">
                        <small>{name}</small>
                        <strong dir="auto">{pharmacyName || t('عرض على الخريطة', 'View on map')}</strong>
                        {pharmacy && (pharmacy.rating_count > 0
                            ? <span aria-label={t('التقييم', 'Rating') + ' ' + format.format(pharmacy.rating) + ' · '
                                + format.format(pharmacy.rating_count) + ' ' + t('تقييمًا', 'ratings')}>
                                <span aria-hidden="true">★</span>{' '}<bdi>{format.format(pharmacy.rating)}</bdi>{' '}
                                ({format.format(pharmacy.rating_count)})</span>
                            : <span>{t('لا توجد تقييمات بعد', 'No ratings yet')}</span>)}
                    </span>
                </Card>;
            })}
        </div>}
    </section>;
}
