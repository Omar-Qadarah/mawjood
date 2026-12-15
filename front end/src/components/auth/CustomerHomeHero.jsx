import { lazy, Suspense, useEffect } from 'react';
import CustomerSearchField from '../../customer/CustomerSearchField.jsx';
import CustomerCityTour from './CustomerCityTour.jsx';

const loadMap = () => import('./CustomerHomeMap.jsx');
const HomeMap = lazy(loadMap);

export default function CustomerHomeHero({ language, city, nextCity, pharmacy, map, tour }) {
    const ar = language === 'ar';
    const t = (a, b) => ar ? a : b;

    useEffect(() => {
        loadMap().catch(() => {});
        import('./customerTourPainter').then(({ loadTourGeometry }) => loadTourGeometry()).catch(() => {});
    }, []);

    return <section className="reference-home-hero">
        {city && !tour.unavailable && <Suspense fallback={null}><HomeMap {...map} city={city} language={language} /></Suspense>}
        <div className="reference-hero-copy" id="home-search">
            <span className="reference-hero-index">{t('جولة في محافظات الأردن', 'Explore Jordan’s governorates')}</span>
            <div className="reference-hero-intro">
                <h1>{t('دواؤك موجود في أقرب صيدلية إليك.', 'Find the nearest pharmacy with your medicine.')}</h1>
                <p>{t('ابحث بالاسم أو المادة الفعالة، وقارن الأسعار واحجز دواءك للاستلام.', 'Search by name or active ingredient, compare prices, and reserve your medicine for pickup.')}</p>
            </div>
            <CustomerSearchField language={language} scan heroStyle />
        </div>
        {city && <CustomerCityTour {...tour} language={language} city={city} pharmacy={pharmacy} next={nextCity} />}
    </section>;
}

