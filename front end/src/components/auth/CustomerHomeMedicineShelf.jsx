import Skeleton from '../Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import PublicImage from '../../customer/PublicImage.jsx';
import { directoryImage } from '../../customer/directoryImage';
import { homeMedicineHref, homeMedicineName, homeMedicineSpec } from './customerHomeMedicine';

// Only expand a wide photo when both outer quarters are blank.
function fitWidePhoto({ currentTarget: image }) {
    if (image.naturalWidth < 1.5 * image.naturalHeight || (!image.crossOrigin && new URL(image.src).origin !== location.origin)) return;
    const sample = document.createElement('canvas');
    sample.width = 64;
    sample.height = 32;
    const context = sample.getContext('2d');
    if (!context) return;
    context.drawImage(image, 0, 0, 64, 32);
    try {
        for (const x of [0, 48]) {
            const pixels = context.getImageData(x, 0, 16, 32).data;
            if (pixels.some(channel => channel < 245)) return;
        }
        image.classList.add('reference-shelf-padded-photo');
    } catch {
        // Keep the entire photo visible if the browser blocks canvas reads.
    }
}

export default function CustomerHomeMedicineShelf({ language, medicines, loading }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;
    const [failedPhotos, setFailedPhotos] = useState([]);
    const shelf = useRef(null);
    const [edges, setEdges] = useState({ start: true, end: true });

    useEffect(() => {
        const track = shelf.current;
        if (!track) return;
        function updateEdges() {
            const position = Math.abs(track.scrollLeft);
            const start = position < 2;
            const end = position + track.clientWidth >= track.scrollWidth - 2;
            setEdges(last => last.start === start && last.end === end ? last : { start, end });
        }
        const observer = new ResizeObserver(updateEdges);
        observer.observe(track);
        track.addEventListener('scroll', updateEdges, { passive: true });
        return () => {
            observer.disconnect();
            track.removeEventListener('scroll', updateEdges);
        };
    }, [medicines.length, language]);

    function slide(direction) {
        const track = shelf.current;
        const [first, second] = track.children;
        if (!second) return;
        const step = second.offsetLeft - first.offsetLeft;
        const count = Math.max(1, Math.round(track.clientWidth / Math.abs(step)));
        track.scrollBy({ left: direction * count * step });
    }

    return <section className="reference-landing-cards reference-landing-examples" aria-labelledby="home-examples-title">
        <div className="reference-landing-heading">
            <div><h2 id="home-examples-title">{t('جرّب البحث', 'Try a search')}</h2>
                <p>{t('عبوات من دليل الأدوية.', 'Packs from the medicine directory.')}</p>
            </div>
            <div className="reference-shelf-actions">
                <a className="reference-landing-action" href="#home-search">{t('البحث عن دواء', 'Find medicine')}</a>
                {medicines.length > 1 && !(edges.start && edges.end) && <>
                    <button type="button" className="reference-landing-action" aria-controls="home-medicines"
                        aria-label={t('الأدوية السابقة', 'Previous medicines')} disabled={edges.start} onClick={() => slide(-1)}>
                        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 6-6 6 6 6" /></svg>
                    </button>
                    <button type="button" className="reference-landing-action" aria-controls="home-medicines"
                        aria-label={t('الأدوية التالية', 'Next medicines')} disabled={edges.end} onClick={() => slide(1)}>
                        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" /></svg>
                    </button>
                </>}
            </div>
        </div>
        {loading && <div className="reference-pack-shelf mw-loading-shelf">
            <Skeleton variant="product" count={6} />
        </div>}
        {medicines.length > 0 && <div ref={shelf} id="home-medicines" className="reference-pack-shelf">{medicines.map(medicine => {
            const name = homeMedicineName(medicine, language);
            const spec = homeMedicineSpec(medicine, language);
            const ingredient = t(medicine.generic_name_ar || medicine.generic_name_en,
                medicine.generic_name_en || medicine.generic_name_ar);
            return <a key={medicine.id} className="reference-shelf-card" href={homeMedicineHref(medicine, language)}>
                <span className="reference-shelf-media">
                    {medicine.photo_url && !failedPhotos.includes(medicine.id)
                        ? <PublicImage maxWidth={480} src={directoryImage(medicine.photo_url)} alt="" onLoad={fitWidePhoto} loading="lazy" decoding="async" fetchPriority="low"
                            onError={() => setFailedPhotos(failed => [...failed, medicine.id])} />
                        : <span className="reference-shelf-no-photo">{t('لا تتوفر صورة للعبوة', 'No package photo available')}</span>}
                </span>
                <span className="reference-shelf-body"><strong>{name}</strong>{ingredient && <small>{ingredient}</small>}
                    <span className="reference-shelf-meta">{spec && <span><bdi>{spec}</bdi></span>}
                        <span>{t('تحقّق من التوفر', 'Check availability')}</span></span>
                </span>
            </a>;
        })}</div>}
    </section>;
}
