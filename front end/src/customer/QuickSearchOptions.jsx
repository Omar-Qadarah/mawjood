import { useState } from 'react';
import { arabic, localizedName, words } from './medicineSearchLocale';
import { pharmacyProfileUrl } from './PharmacyCard';
import { medicinePackFormatters } from './medicine-pack-format';

const t = (ar, en) => arabic ? ar : en;
const { strengthFor, sizeFor } = medicinePackFormatters(arabic ? 'ar' : 'en');
const money = new Intl.NumberFormat(arabic ? 'ar-JO' : 'en-JO', {
    style: 'currency', currency: 'JOD', maximumFractionDigits: 3,
});

export default function QuickSearchOptions({ filters, updateFilters, hasLocation, pickLocation,
    pharmacies, medicineId, matches, page, loading }) {
    const [comparing, setComparing] = useState(false);
    const packId = medicineId || (matches?.total === 1 && matches.data[0]?.id);
    const active = comparing && filters.sort === 'price' && filters.inStock;
    const choices = [
        ['distance', t('الأقرب', 'Nearest')],
        ['price', t('الأرخص', 'Cheapest')],
        ['rating', t('الأعلى تقييمًا', 'Top rated')],
    ];

    return <div className="quick-search">
        <div className="quick-search-options" role="group" aria-label={t('خيارات سريعة', 'Quick options')}>
            {choices.map(([sort, label]) => <button key={sort} type="button" data-sort={sort}
                aria-pressed={filters.sort === sort}
                onClick={() => {
                    if (sort === 'distance' && !hasLocation) return pickLocation();
                    setComparing(false);
                    updateFilters({ sort: filters.sort === sort ? 'recommended' : sort });
                }}>{label}</button>)}
            <button type="button" aria-expanded={active} onClick={() => {
                setComparing(!active);
                if (!active && (filters.sort !== 'price' || !filters.inStock)) {
                    updateFilters({ sort: 'price', inStock: true });
                }
            }}>{t('مقارنة الأسعار', 'Compare prices')}</button>
        </div>
        {active && !loading && !packId && <p role="status">
            {t('اختر عبوة واحدة من الأدوية المطابقة لمقارنة سعرها.', 'Select one matching pack to compare prices.')}
        </p>}
        {active && !loading && packId && <PriceList {...{ pharmacies, packId, page }} />}
    </div>;
}

function PriceList({ pharmacies, packId, page }) {
    const offers = pharmacies.flatMap(pharmacy => {
        const listing = pharmacy.listings.find(item => String(item.medicine.id) === String(packId));
        return listing ? [{ pharmacy, price: Math.round(Number(listing.selling_price) * 1000), pack: listing.medicine }] : [];
    });
    if (!offers.length) return null;
    const { price: lowest, pack } = offers[0];
    return <section className="quick-prices">
        <strong><bdi>{localizedName(pack)}</bdi> · <bdi>{[strengthFor(pack), sizeFor(pack)].filter(Boolean).join(' · ')}</bdi></strong>
        <p>{t('العبوات المتوفرة فقط · الفرق عن أقل سعر في هذه الصفحة', 'In stock only · Difference from the lowest price on this page')}</p>
        <div>{offers.map(({ pharmacy, price }) => <a key={pharmacy.id} href={pharmacyProfileUrl(pharmacy.profile_url, packId)}>
            <span><bdi>{localizedName(pharmacy)}</bdi>{pharmacy.distance_km != null && <small> · {pharmacy.distance_km} {words.km}</small>}</span>
            <bdi>{money.format(price / 1000)}</bdi>
            <small>{price === lowest ? (page === 1 ? t('الأرخص', 'Lowest') : t('الأقل بالصفحة', 'Page low'))
                : <bdi>+{money.format((price - lowest) / 1000)}</bdi>}</small>
        </a>)}</div>
    </section>;
}
