import { useNavigate } from 'react-router';
import CustomerIcon from './CustomerIcon.jsx';
import SmartMedicineButton from './SmartMedicineButton.jsx';

export default function CustomerSearchField({ language, scan = false, header = false, className = '', heroStyle = false,
    scanHref, id, inputRef, value, onChange, onSubmit, onSmartSearch }) {
    const navigate = useNavigate();
    function search(event) {
        event.preventDefault();
        navigate('/search?' + new URLSearchParams(new FormData(event.currentTarget)));
    }
    const ar = language === 'ar';
    function applyCorrection(term) {
        if (onSmartSearch) onSmartSearch(term);
        else navigate('/search?' + new URLSearchParams({ lang: language, search: term, smart_correction: '1' }));
    }
    return <form className={`customer-reference-search${heroStyle ? ' reference-hero-search' : ''} ${className}`}
        action="/search" method="get" role="search" onSubmit={onSubmit ?? search}>
        <input type="hidden" name="lang" value={language} />
        <div className="reference-query">
            {header ? <span className="reference-search-icon" aria-hidden="true" /> : <CustomerIcon name="search" />}
            <input type="search" required={!onSubmit} name="search" maxLength={150} dir="auto" id={id} ref={inputRef}
                value={value} onChange={onChange} placeholder={ar ? 'اسم الدواء' : 'Medicine name'}
                aria-label={ar ? 'اسم الدواء أو المادة الفعالة' : 'Medicine or active ingredient name'} />
            <SmartMedicineButton language={language} value={value} onResult={applyCorrection} />
            {scan && <a className="reference-query-scan" href={scanHref || '/read-prescription?lang=' + language}
                aria-label={ar ? 'اقرأ وصفة طبية' : 'Read a prescription'}><CustomerIcon name="scan" /></a>}
        </div>
        <button type="submit" aria-label={ar ? 'بحث' : 'Search'}>
            <span>{ar ? 'بحث' : 'Search'}</span>
            {heroStyle && <CustomerIcon name="search" />}
        </button>
    </form>;
}
