import { pageSizePreference } from '../components/pageSizePreference.js';
import Pagination from './Pagination.jsx';
import DirectoryMotion from './DirectoryMotion.jsx';
import { useDirectoryLayout } from './DirectoryLayout';
import useMobileLayout from './useMobileLayout';
import DirectoryToolbar from './DirectoryToolbar.jsx';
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

const preference = pageSizePreference('customer.medicines', [12, 24, 48, 96], null);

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
    const [size, setSize] = useState(() => preference.read());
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
    const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO');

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
            <DirectoryToolbar {...{ mobile, fields, t, activeCount, language, layout, heading }}
                status={response && <>{number.format(response.meta.total)} {t('نتيجة', 'results')}</>} />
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
            {response && <Pagination simple={!mobile} key={currentPage} busy={loading} t={t}
                number={number} current={currentPage} last={lastPage} size={size ?? response.meta.per_page}
                sizes={response.meta.per_page_options} onPage={changePage}
                onSize={value => { setSize(preference.save(value)); setPage(1); }} />}
        </section>
        <CustomerHomeFooter language={language} searchTarget={'/search?lang=' + language + '#medicine-query'} />
    </>;
}
