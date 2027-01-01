import MedicineSearchTools from './MedicineSearchTools.jsx';
import { useState } from 'react';
import MedicineInput from './MedicineInput';
import RecentSearches from './RecentSearches.jsx';
import { loadRecent, storeRecent, withSearch } from './recentSearches.js';
import { useNavigate } from 'react-router';
import CustomerIcon from './CustomerIcon.jsx';

export default function CustomerSearchField({ language, scan = false, header = false, className = '', heroStyle = false,
    rememberSearch = true, scanHref, id, inputRef, value, onChange, onSubmit, onSmartSearch }) {
    const navigate = useNavigate();
    const [terms, setTerms] = useState(() => rememberSearch ? loadRecent() : []);
    function update(next) {
        if (!rememberSearch) return;
        storeRecent(next);
        setTerms(next);
    }
    function repeat(term, medicineId) {
        update(withSearch(loadRecent(), term));
        if (onSubmit) return onSubmit(null, term, medicineId);
        const params = new URLSearchParams({ lang: language, search: term });
        if (medicineId) params.set('medicine_id', medicineId);
        navigate('/search?' + params);
    }
    function search(event) {
        const field = event.currentTarget.elements.namedItem('search');
        update(withSearch(terms, field.value));
        field.blur();
        if (onSubmit) return onSubmit(event);
        event.preventDefault();
        navigate('/search?' + new URLSearchParams(new FormData(event.currentTarget)));
    }
    const ar = language === 'ar';
    function applyCorrection(term) {
        update(withSearch(terms, term));
        if (onSmartSearch) onSmartSearch(term);
        else navigate('/search?' + new URLSearchParams({ lang: language, search: term, smart_correction: '1' }));
    }
    return <form className={`customer-reference-search${heroStyle ? ' reference-hero-search' : ''} ${className}`}
        action="/search" method="get" role="search" onSubmit={search}>
        <input type="hidden" name="lang" value={language} />
        <div className="reference-query">
            {header ? <span className="reference-search-icon" aria-hidden="true" /> : <CustomerIcon name="search" />}
            <MedicineInput language={language} enabled={rememberSearch} onPick={repeat} syncRecent={setTerms}
                type="search" autoComplete="off" enterKeyHint="search" required={!onSubmit} name="search" maxLength={150} dir="auto" id={id} inputRef={inputRef}
                value={value} onChange={onChange} placeholder={ar ? 'اسم الدواء' : 'Medicine name'}
                aria-label={ar ? 'اسم الدواء أو المادة الفعالة' : 'Medicine or active ingredient name'} />
            <RecentSearches terms={terms} ar={ar} onChange={update} onSearch={repeat} />
            <MedicineSearchTools language={language} value={value} onScan={repeat} onResult={applyCorrection}
                prescription={scan && (scanHref || '/read-prescription?lang=' + language)} />
        </div>
        <button type="submit" aria-label={ar ? 'بحث' : 'Search'}>
            <span>{ar ? 'بحث' : 'Search'}</span>
            {heroStyle && <CustomerIcon name="search" />}
        </button>
    </form>;
}
