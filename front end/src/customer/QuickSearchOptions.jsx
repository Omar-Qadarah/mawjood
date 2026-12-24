import { arabic } from './medicineSearchLocale';

const t = (ar, en) => arabic ? ar : en;

export default function QuickSearchOptions({ filters, updateFilters, hasLocation, pickLocation }) {
    const choices = [
        ['distance', t('الأقرب', 'Nearest')],
        ['rating', t('الأعلى تقييمًا', 'Top rated')],
    ];

    return <div className="quick-search-options" role="group" aria-label={t('خيارات سريعة', 'Quick options')}>
        {choices.map(([sort, label]) => <button key={sort} type="button" data-sort={sort}
            aria-pressed={filters.sort === sort}
            onClick={() => {
                if (sort === 'distance' && !hasLocation) return pickLocation();
                updateFilters({ sort: filters.sort === sort ? 'recommended' : sort });
            }}>{label}</button>)}
    </div>;
}
