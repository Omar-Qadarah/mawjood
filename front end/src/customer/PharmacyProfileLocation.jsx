import Skeleton from '../components/Skeleton.jsx';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasMapCoordinates, pharmacyDirectionsUrl } from './medicine-map-location';

const Map = lazy(() => import('./MedicineSearchMap.jsx'));
const mapName = pharmacy => pharmacy.name_en;

export default function PharmacyProfileLocation({ profile, language, mobile = false }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const [wide, setWide] = useState(() => matchMedia('(min-width: 761px)').matches);
    const [open, setOpen] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const dialog = useRef(null);
    const trigger = useRef(null);
    const returnTop = useRef(0);
    const markUnavailable = useCallback(() => setUnavailable(true), []);
    const pharmacy = useMemo(() => ({
        id: profile.id, name_en: profile.name, city: profile.city, address: profile.address, coordinates: profile.coordinates,
        photo_url: profile.photoUrl, profile_url: '#pharmacy-name', distance_km: null, open_now: profile.openNow,
    }), [profile]);
    const points = useMemo(() => hasMapCoordinates(pharmacy) ? [pharmacy] : [], [pharmacy]);
    const words = useMemo(() => ar ? {
        mapLabel: 'خريطة موقع الصيدلية', mapLoading: 'جارٍ تحميل الخريطة…', closeDetails: 'إغلاق تفاصيل الصيدلية',
        directions: 'الاتجاهات', open: 'مفتوحة الآن', closed: 'مغلقة الآن',
    } : {
        mapLabel: 'Pharmacy location map', mapLoading: 'Loading map…', closeDetails: 'Close pharmacy details',
        directions: 'Directions', open: 'Open now', closed: 'Closed now',
    }, [ar]);

    useEffect(() => {
        const media = matchMedia('(min-width: 761px)');
        const resize = () => {
            if (media.matches) dialog.current?.close();
            setWide(media.matches);
        };
        media.addEventListener('change', resize);
        return () => media.removeEventListener('change', resize);
    }, []);

    if (mobile === wide) return null;
    const card = <section className="pharmacy-profile-map pharmacy-profile-panel">
        <h2>{t('الموقع', 'Location')}</h2>
        <div className="reference-search-map-frame">
            {unavailable || !points.length ? <p role="status">{t('الخريطة غير متاحة حاليًا.', 'The map is currently unavailable.')}</p>
                : <Suspense fallback={<Skeleton variant="detail" label={words.mapLoading} />}>
                    <Map referenceMode profileMode pharmacies={points} words={words} localizedName={mapName} onUnavailable={markUnavailable} />
                </Suspense>}
        </div>
        <a className="pharmacy-profile-primary pharmacy-profile-directions" href={pharmacyDirectionsUrl(pharmacy)}
            target="_blank" rel="noopener noreferrer">{words.directions}</a>
    </section>;

    if (!mobile) return <aside className="pharmacy-profile-side">{card}</aside>;
    return <div className="pharmacy-profile-mobile-map">
        <button ref={trigger} aria-haspopup="dialog" className="pharmacy-profile-secondary" type="button" onClick={() => {
            returnTop.current = window.scrollY;
            setUnavailable(false);
            setOpen(true);
            dialog.current.showModal();
        }}>{t('عرض الخريطة', 'Show map')}</button>
        <dialog ref={dialog} className="pharmacy-profile-map-dialog" aria-labelledby="pharmacy-mobile-map-title" onClose={() => {
            setOpen(false);
            trigger.current?.focus({ preventScroll: true });
            window.scrollTo({ top: returnTop.current, behavior: 'instant' });
        }} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
            <header><h2 id="pharmacy-mobile-map-title">{t('موقع الصيدلية', 'Pharmacy location')}</h2>
                <button type="button" className="pharmacy-profile-secondary" aria-label={t('إغلاق', 'Close')}
                    autoFocus onClick={() => dialog.current.close()}>×</button></header>
            {open && card}
        </dialog>
    </div>;
}
