import { useEffect, useState } from 'react';
import PublicImage from '../../customer/PublicImage.jsx';
import { directoryImage } from '../../customer/directoryImage';

export default function CustomerCityTour({ language, city, pharmacy, playing, progressing, next, reduced, unavailable, selected, onSelect, onToggle, onAdvance }) {
    const ar = language === 'ar';
    const index = ar ? 0 : 1;
    const t = (a, b) => ar ? a : b;
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);
    const clock = new Intl.DateTimeFormat(ar ? 'ar-JO' : 'en-GB', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Amman',
    });
    const pharmacyName = pharmacy && (ar ? pharmacy.name_ar || pharmacy.name_en : pharmacy.name_en || pharmacy.name_ar);
    const PharmacyRow = pharmacy && !unavailable ? 'button' : 'div';
    const action = PharmacyRow === 'button' ? {
        type: 'button', 'aria-pressed': selected, onClick: () => onSelect(pharmacy.id),
        'aria-label': t('عرض موقع ', 'Show location for ') + pharmacyName,
    } : {};
    return <aside className="reference-map-tour" aria-label={t('جولة المدن على الخريطة', 'City map tour')}>
        <div className="reference-tour-heading">
            <div><small>{t('على الخريطة الآن', 'Now exploring')}</small><strong>{city.names[index]}</strong></div>
            <time dateTime={now.toISOString()}>{clock.format(now)}</time>
        </div>
        <PharmacyRow className="reference-tour-pharmacy" {...action}>
            <span className="reference-tour-photo" aria-hidden="true">
                {pharmacy?.photo_url && <PublicImage maxWidth={192} src={directoryImage(pharmacy.photo_url)} alt="" decoding="async" key={pharmacy.photo_url} onError={event => { event.currentTarget.hidden = true; }} />}
            </span>
            <span className="reference-tour-pharmacy-text"><strong>{pharmacyName || city.names[index]}</strong>
                <small>{pharmacy?.displayArea ?? city.names[index]}</small></span>
        </PharmacyRow>
        <div className="reference-tour-actions"><small>{t('التالي', 'Next')} · {next.names[index]}</small>
            <button type="button" hidden={reduced || unavailable} onClick={onToggle}>
                {playing ? t('إيقاف الحركة', 'Pause map') : t('تشغيل الحركة', 'Play map')}
            </button>
        </div>
        <div className="reference-tour-track" aria-hidden="true"><span key={city.id} onAnimationEnd={onAdvance}
            style={{ animationPlayState: progressing ? 'running' : 'paused' }} /></div>
    </aside>;
}
