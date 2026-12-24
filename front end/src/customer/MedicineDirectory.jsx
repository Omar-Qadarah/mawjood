import PharmacyDirectoryPagination from './PharmacyDirectoryPagination.jsx';
import DirectoryMotion from './DirectoryMotion.jsx';
import { DirectoryLayout, useDirectoryLayout } from './DirectoryLayout';
import { Favorites } from './Favorites';
import useMobileLayout from './useMobileLayout';
import DirectoryFilters from './DirectoryFilters.jsx';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import SmartMedicineButton from './SmartMedicineButton.jsx';
import { useEffect, useRef, useState } from 'react';
import CustomerHomeFooter from '../components/auth/CustomerHomeFooter.jsx';
import { request } from '../services/laravel';
import MedicineDirectoryCard from './MedicineDirectoryCard';
import MedicineInput from './MedicineInput';
import { loadRecent, storeRecent, withSearch } from './recentSearches';
import PrescriptionSearchField from './PrescriptionSearchField';
import CustomerIcon from './CustomerIcon';
import { medicineForm } from '../features/admin-medicines/medicineDisplay.js';
import './medicine-directory.css';

const defaults = { form: '', dispensing: '', in_stock: false, sort: '' };

export default function MedicineDirectory({ language, prescriptionUrl, onOpenMedicine }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const [compact, setCompact] = useState(() => matchMedia('(max-width: 870px)').matches);
    useEffect(() => {
        const media = matchMedia('(max-width: 870px)');
        const resize = () => setCompact(media.matches);
        media.addEventListener('change', resize);
        return () => media.removeEventListener('change', resize);
    }, []);
    const [input, setInput] = useState('');
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState(defaults);
    const [response, setResponse] = useState(null);
    const [suggestion, setSuggestion] = useState('');
    const [page, setPage] = useState(1);
    const [size, setSize] = useState();
    const [retry, setRetry] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const layout = useDirectoryLayout();
    const mobile = useMobileLayout();
    const heading = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        const query = new URLSearchParams({ lang: language, page });
        if (size) query.set('per_page', size);
        for (const [key, value] of Object.entries(filters)) {
            if (value) query.set(key, value === true ? '1' : value);
        }

        async function loadDirectory() {
            setLoading(true);
            setError(false);
            try {
                const load = term => request('/medicines/catalog', { query: { ...Object.fromEntries(query), search: term || undefined }, signal: controller.signal });
                const result = await load(search);
                if (controller.signal.aborted) return;
                setResponse(result);
            } catch {
                if (!controller.signal.aborted) { setError(true); setResponse(null); }
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        loadDirectory();
        return () => controller.abort();
    }, [filters, language, page, retry, search, size]);

    function filter(name, value) {
        setFilters(current => ({ ...current, [name]: value }));
        setPage(1);
    }

    const clearFilters = <button className="directory-secondary" type="button" onClick={() => {
        setInput(''); setSearch(''); setSuggestion(''); setFilters(defaults); setPage(1);
    }}>{t('مسح الفلاتر', 'Clear filters')}</button>;

    function submit(event) {
        event.preventDefault();
        event.currentTarget.querySelector('input[type="search"]')?.blur();
        runSearch(input);
    }

    function runSearch(term) {
        storeRecent(withSearch(loadRecent(), term));
        setSuggestion('');
        setInput(term);
        setSearch(term.trim());
        setPage(1);
        heading.current?.scrollIntoView({ block: 'start' });
    }

    function changePage(next) {
        setPage(next);
        heading.current?.scrollIntoView({ block: 'start' });
    }

    const currentPage = response?.meta.current_page ?? page;
    const lastPage = response?.meta.last_page ?? 1;
    const number = (value) => new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO').format(value);

    const activeCount = Object.values(filters).filter(Boolean).length;

    const fields = <>
            <label>{t('الشكل الدوائي', 'Dosage form')}<select value={filters.form} onChange={e => filter('form', e.target.value)}>
                <option value="">{t('جميع الأشكال', 'All forms')}</option>
                {response?.meta.forms.map(form => <option key={form} value={form}>{medicineForm(form, language)}</option>)}
            </select></label>
            <label className="directory-check"><input type="checkbox" checked={filters.dispensing === 'prescription'}
                onChange={e => filter('dispensing', e.target.checked ? 'prescription' : '')} />
                {t('يتطلب وصفة', 'Prescription only')}
            </label>
            <label className="directory-check"><input type="checkbox" checked={filters.in_stock} onChange={e => filter('in_stock', e.target.checked)} />
                {t('المتوفر فقط', 'In stock only')}
            </label>
            <label>{t('الترتيب', 'Sort')}<select value={filters.sort} onChange={e => filter('sort', e.target.value)}>
                <option value="">{t('الترتيب الافتراضي', 'Default order')}</option>
                <option value="asc">{t('الاسم تصاعديًا', 'Name ascending')}</option>
                <option value="desc">{t('الاسم تنازليًا', 'Name descending')}</option>
            </select></label>
            {clearFilters}
    </>;

    return <>
        <section className="directory-page" aria-labelledby="medicine-directory-title">
            <header className="medicine-directory-hero" lang={language}>
                <DirectoryMotion />
                <div className="directory-intro">
                    <h1 id="medicine-directory-title">{t('دليل الأدوية', 'Medicines')}</h1>
                    <form className="directory-hero-search" role="search" onSubmit={submit}>
                        <PrescriptionSearchField href={prescriptionUrl}>
                            <span className="directory-query-icon" aria-hidden="true"><CustomerIcon name="search" /></span>
                            <MedicineInput language={language} onPick={runSearch} type="search" enterKeyHint="search" aria-label={t('ابحث في دليل الأدوية', 'Search the medicine directory')}
                                placeholder={compact ? t('اسم الدواء', 'Medicine') : t('اسم الدواء أو المادة الفعّالة', 'Medicine or active ingredient')} maxLength={100}
                                value={input} onChange={event => { setSuggestion(''); setInput(event.target.value); }} />
                            <SmartMedicineButton language={language} value={input} onResult={term => {
                                setSuggestion(term); setInput(term); setSearch(term); setPage(1);
                            }} />
                        </PrescriptionSearchField>
                        <button className="directory-action" type="submit">{t('بحث', 'Search')}</button>
                    </form>
                </div>
            </header>
            {!mobile && <div className="directory-toolbar">{fields}</div>}
            <div className="directory-result-head" ref={heading}>
                {mobile && <DirectoryFilters t={t} count={activeCount}>{fields}</DirectoryFilters>}
                <Favorites language={language} />
                <DirectoryLayout {...layout} language={language} />
                <h2>{t('نتائج البحث', 'Search results')}</h2>
                {response && <span role="status">{number(response.meta.total)} {t('نتيجة', 'results')}</span>}
            </div>
            {suggestion && <p role="status" className="directory-status">{t('نتائج البحث عن', 'Showing results for')} <bdi>{suggestion}</bdi></p>}
            <div className="directory-grid" ref={layout.grid} data-list={layout.list || undefined} aria-busy={loading}>
                {loading ? <Skeleton variant="product" count={8} label={t('جارٍ تحميل الأدوية…', 'Loading medicines…')} />
                    : error ? <div className="directory-status">
                        <Toast error>{t('تعذّر تحميل دليل الأدوية.', 'The medicine directory could not be loaded.')}</Toast>
                        <button className="directory-secondary" type="button" onClick={() => setRetry(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button>
                    </div>
                    : response?.data.length ? response.data.map((medicine, index) => <MedicineDirectoryCard priority={index < 2} key={medicine.id} {...{ medicine, language, onOpenMedicine }} />)
                    : <div className="directory-status"><p>{t('لا توجد أدوية تطابق البحث والفلاتر.', 'No medicines match your search and filters.')}</p>
                        {(activeCount > 0 || search) && clearFilters}
                    </div>}
            </div>
            {response && mobile && <PharmacyDirectoryPagination key={currentPage} busy={loading} t={t}
                number={{ format: number }} current={currentPage} last={lastPage} size={size ?? response.meta.per_page}
                sizes={response.meta.per_page_options} onPage={changePage}
                onSize={value => { setSize(value); setPage(1); }} />}
            {response && !mobile && <div className="directory-pagination">
                <label>{t('النتائج في الصفحة', 'Results per page')} <select value={size ?? response.meta.per_page} onChange={e => { setSize(Number(e.target.value)); setPage(1); }}>
                    {response.meta.per_page_options.map(value => <option key={value} value={value}>{number(value)}</option>)}
                </select></label>
                <div>
                    <button type="button" className="directory-secondary" disabled={loading || currentPage <= 1} onClick={() => changePage(currentPage - 1)}>{t('السابق', 'Previous')}</button>
                    <span>{number(currentPage)} / {number(lastPage)}</span>
                    <button type="button" className="directory-secondary" disabled={loading || currentPage >= lastPage} onClick={() => changePage(currentPage + 1)}>{t('التالي', 'Next')}</button>
                </div>
            </div>}
        </section>
        <CustomerHomeFooter language={language} searchTarget={'/search?lang=' + language + '#medicine-query'} />
    </>;
}
