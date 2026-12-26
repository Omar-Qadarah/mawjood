import SearchSuggestions from './SearchSuggestions';
import { arabic, localizedName, words } from './medicineSearchLocale.js';
import { medicinePackFormatters } from './medicine-pack-format';

const { strengthFor, sizeFor } = medicinePackFormatters(arabic ? 'ar' : 'en');

export default function SearchEmptyState({ unavailablePack, nationwideStockSearch, medicineId, onChoosePack,
    expandSearch, continuation, search, showSearch, inStock, updateFilters, browsePharmacies, corrected }) {
    return <>
        {unavailablePack && <div className="reference-pack-empty">
            <p role="status">{arabic ? 'لا توجد صيدليات توفّر هذه العبوة ' : 'No pharmacies have this pack '}
                {nationwideStockSearch ? (arabic ? 'حاليًا.' : 'in stock right now.')
                    : (arabic ? 'ضمن الفلاتر الحالية.' : 'in stock with the current filters.')}
                <strong><bdi>{localizedName(unavailablePack)}</bdi> · <bdi>{strengthFor(unavailablePack) || '—'}</bdi>
                    {' · '}<bdi>{sizeFor(unavailablePack) || '—'}</bdi></strong></p>
            <button type="button" className="reference-mobile-map-toggle"
                onClick={onChoosePack}>
                {arabic ? 'اختيار عبوة أخرى' : 'Choose another pack'}
            </button>
        </div>}
        {unavailablePack && expandSearch}
        {!unavailablePack && <div className="reference-search-empty" role="status">
            <h3>{words.emptyTitle}</h3>
            {!continuation && search && !medicineId && !expandSearch && <SearchSuggestions key={search} search={search} onSelect={showSearch} />}
            {inStock && <button className="mw-context-action" type="button" onClick={() => updateFilters({ inStock: false })}>
                {arabic ? 'عرض غير المتوفر أيضًا' : 'Include out-of-stock items'}
            </button>}
            <p>{browsePharmacies || expandSearch ? words.noPharmacies : words.empty}</p>
            {expandSearch || (search && !corrected && <p>{words.emptyHelp}</p>)}
            <a href={'/medicine-directory?lang=' + (arabic ? 'ar' : 'en')}>{words.catalog}</a>
        </div>}
    </>;
}
