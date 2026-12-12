import CustomerIcon from './CustomerIcon.jsx';
import SmartMedicineButton from './SmartMedicineButton.jsx';

export default function CustomerSearchField({ language, scan = false, header = false, className = '', heroStyle = false,
    scanHref, id, inputRef, value, onChange, onSubmit, onSmartSearch }) {
    const ar = language === 'ar';
    function applyCorrection(term) {
        if (onSmartSearch) onSmartSearch(term);
        else window.location.assign('/search?' + new URLSearchParams({ lang: language, search: term, smart_correction: '1' }));
    }
    return <form className={`customer-reference-search${heroStyle ? ' reference-hero-search' : ''} ${className}`}
        action="/search" method="get" role="search" onSubmit={onSubmit}>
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
        <button type="submit">{ar ? 'بحث' : 'Search'}</button>
    </form>;
}
