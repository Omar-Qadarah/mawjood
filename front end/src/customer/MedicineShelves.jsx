import { useEffect, useRef, useState } from 'react';
import { request } from '../services/laravel';
import { readViews } from './ProfileActions';
import { Favorite } from './Favorites';
import { MedicinePackageImage } from './CatalogCard';
import { medicinePackFormatters } from './medicine-pack-format';

function Shelf({ title, rows, language, t, children }) {
    const [expanded, setExpanded] = useState(false);
    const section = useRef(null);
    const { sizeFor } = medicinePackFormatters(language);
    const count = expanded ? rows.length : Math.min(4, rows.length);
    const number = new Intl.NumberFormat(language === 'ar' ? 'ar-JO' : 'en');
    function toggle() {
        if (expanded) section.current.scrollIntoView({ block: 'start', behavior: 'instant' });
        setExpanded(!expanded);
    }
    return <section className="med-shelf" ref={section} aria-label={title}>
        <h2>{title}{rows.length > 0 && <small>{number.format(count)} {t('من', 'of')} {number.format(rows.length)}</small>}</h2>
        {children}
        <div className="med-grid">{rows.slice(0, count).map(row => {
            const name = row['name_' + language] || row.name_en || row.name_ar || row.name;
            return <article key={row.id}>
                <a href={'/medicine-directory?catalog_item=' + row.id + '&lang=' + language}>
                    <MedicinePackageImage photo={row.photo_url} maxWidth={320} />
                    <strong><bdi>{name}</bdi></strong>
                    <small>{row['generic_name_' + language] || row.generic_name_en}</small>
                    <small>{sizeFor(row)}</small>
                    <span>{t('عرض التفاصيل', 'View details')} <i aria-hidden="true">›</i></span>
                </a>
                <Favorite type="medicine" id={Number(row.id)} name={name} language={language}
                    names={{ ar: row.name_ar || name, en: row.name_en || name }} detail={sizeFor(row)} />
            </article>;
        })}</div>
        {rows.length > 4 && <button className="medicine-profile-control" type="button" aria-expanded={expanded} onClick={toggle}>
            {expanded ? t('عرض أقل', 'Show less') : t('مشاهدة المزيد', 'Show more')} <i aria-hidden="true">⌄</i>
        </button>}
    </section>;
}

export default function MedicineShelves({ packs, id, language, t }) {
    const root = useRef(null);
    const [attempt, retry] = useState(0);
    const [related, setRelated] = useState(null);
    const [recent] = useState(() => readViews()
        .filter(row => row.type === 'medicine' && !packs.some(pack => String(pack.id) === String(row.id)))
        .map(({ id, name, pack }) => ({
            id, name, generic_name_ar: String(pack?.generic_name_ar || ''), generic_name_en: String(pack?.generic_name_en || ''),
            pack_size: pack?.pack_size, pack_unit: String(pack?.pack_unit || ''),
            photo_url: /^\/(?![\\/])/.test(pack?.photo_url) ? pack.photo_url : null,
        })));
    useEffect(() => {
        const controller = new AbortController();
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            request('/medicines/related/' + id, { signal: controller.signal })
                .then(response => setRelated(response.data))
                .catch(() => { if (!controller.signal.aborted) setRelated(false); });
        }, { rootMargin: '180px' });
        observer.observe(root.current);
        return () => { observer.disconnect(); controller.abort(); };
    }, [id, attempt]);
    return <div ref={root}>
        <Shelf title={t('البدائل المتوفرة', 'Available alternatives')} rows={related || []} language={language} t={t}>
            {related === false ? <button type="button" className="medicine-profile-control" onClick={() => { setRelated(null); retry(n => n + 1); }}>
                {t('إعادة المحاولة', 'Try again')}</button> : <p>{related === null ? t('جارٍ البحث…', 'Looking for alternatives…')
                    : related.length ? t('اسأل الصيدلي قبل الاستبدال حتى عند تطابق التركيز والشكل الدوائي.', 'Ask a pharmacist before switching, even when strength and form match.')
                    : t('لا توجد بدائل مطابقة متوفرة حاليًا.', 'No matching alternatives in stock right now.')}</p>}
        </Shelf>
        <Shelf title={t('شوهد مؤخرًا', 'Recently viewed')} rows={recent} language={language} t={t}>
            {!recent.length && <p>{t('ستظهر هنا الأدوية الأخرى التي تتصفّحها في هذه الجلسة.', 'Other medicines you view in this session will appear here.')}</p>}
        </Shelf>
    </div>;
}
