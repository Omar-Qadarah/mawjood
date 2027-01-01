import { lazy, Suspense, useEffect } from 'react';
import CustomerSearchField from '../../customer/CustomerSearchField.jsx';
import CustomerCityTour from './CustomerCityTour.jsx';

const loadMap = () => import('./CustomerHomeMap.jsx');
const HomeMap = lazy(loadMap);

// Start the shared geometry as soon as the home chunk is evaluated.
const painter = import('./customerTourPainter');
painter.then(({ loadTourGeometry }) => loadTourGeometry()).catch(() => {});

export default function CustomerHomeHero({ language, city, nextCity, pharmacy, map, tour }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;

    useEffect(() => {
        loadMap().catch(() => {});
    }, []);

    useEffect(() => {
        if (city?.id) painter.then(({ preloadTourDistrict }) => preloadTourDistrict(city.id)).catch(() => {});
    }, [city?.id]);

    return <section className="reference-home-hero">
        {city && !tour.unavailable && <Suspense fallback={null}><HomeMap {...map} city={city} language={language} /></Suspense>}
        <div className="reference-hero-copy" id="home-search">
            <span className="reference-hero-index">{t('جولة في محافظات الأردن', 'Explore Jordan’s governorates')}</span>
            {city && !tour.unavailable && <div className="home-tour-control">
                <span>{city.names[ar ? 0 : 1]}</span>
                {!tour.reduced && <button type="button" onClick={tour.onToggle}
                    aria-label={tour.playing ? t('إيقاف الحركة', 'Pause map') : t('تشغيل الحركة', 'Play map')}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                        <path d={tour.playing ? 'M4 2h3v12H4zM9 2h3v12H9z' : 'M4 2v12l10-6z'} />
                    </svg>
                </button>}
            </div>}
            <div className="reference-hero-intro">
                <h1><span className="home-wide-title">{t('دواؤك موجود في أقرب صيدلية إليك.', 'Find the nearest pharmacy with your medicine.')}</span>
                    <span className="home-phone-title">{t('دواؤك موجود', 'Find your medicine')}{' '}
                        <span>{t('في أقرب صيدلية إليك', 'at a nearby pharmacy')}</span>
                    </span>
                </h1>
                <p><span className="home-wide-hint">{t('ابحث بالاسم أو المادة الفعالة واحجز دواءك للاستلام.', 'Search by name or active ingredient and reserve your medicine for pickup.')}</span>
                    <span className="home-phone-hint">{t('تحقّق من التوفر واحجز دواءك للاستلام', 'Check availability and reserve for pickup')}</span>
                </p>
            </div>
            <CustomerSearchField language={language} scan heroStyle />
        </div>
        {city && <CustomerCityTour {...tour} language={language} city={city} pharmacy={pharmacy} next={nextCity} />}
    </section>;
}

