import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useLiveStock } from '../hooks/useLiveRead.js';
import SmartMedicineButton from './SmartMedicineButton.jsx';
import { useEffect, useRef, useState } from 'react';
import { listPharmacyMedicines } from '../services/pharmacyDirectory';
import CustomerIcon from './CustomerIcon.jsx';
import PharmacyInventoryCard from './PharmacyInventoryCard.jsx';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';

const defaults = { search: '', page: 1, per_page: 10, in_stock: 0, dispensing: '', sort: 'asc' };
const pageSizes = [10, 20, 50, 100];

export default function PharmacyProfileInventory({ profile, language, medicineUrl, searchUrl, mobileMap, selectedId }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO');
    const draft = useReservationDraft();
    const reviewUrl = draft.reviewUrlFor(profile.id);
    const [input, setInput] = useState('');
    const [filters, setFilters] = useState(defaults);
    const [corrected, setCorrected] = useState('');
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(false);
    const [pageText, setPageText] = useState('1');
    const [selected, setSelected] = useState(null);

    useEffect(() => {
        if (!selectedId) return;
        const controller = new AbortController();
        listPharmacyMedicines(medicineUrl, { catalog: 1, medicine_id: selectedId }, controller.signal)
            .then(response => { if (!controller.signal.aborted) setSelected(response.data[0] ?? null); })
            .catch(() => { /* The main inventory is requested independently. */ });
        return () => controller.abort();
    }, [medicineUrl, selectedId]);

    useEffect(() => {
        const query = input.trim();
        if (query === filters.search) return;
        const timer = setTimeout(() => {
            setCorrected('');
            setPageText('1');
            setFilters(current => ({ ...current, search: query, page: 1 }));
        }, 350);
        return () => clearTimeout(timer);
    }, [input, filters.search]);

    useEffect(() => {
        const controller = new AbortController();
        setBusy(true);
        setError(false);
        listPharmacyMedicines(medicineUrl, { ...filters, catalog: 1, lang: language }, controller.signal)
            .then(result => {
                if (controller.signal.aborted) return;
                setResult(result);
            })
            .catch(() => { if (!controller.signal.aborted) setError(true); })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [medicineUrl, language, filters]);

    useLiveStock(!busy && !error && !!result, JSON.stringify([medicineUrl, language, filters, selectedId]),
        signal => Promise.all([
            listPharmacyMedicines(medicineUrl, { ...filters, catalog: 1, lang: language }, signal),
            selectedId && listPharmacyMedicines(medicineUrl, { catalog: 1, medicine_id: selectedId }, signal),
        ]), ([page, item]) => {
            setResult(page);
            if (item) setSelected(item.data[0] ?? null);
        });

    const results = useRef(null);
    const lastPage = result?.meta.last_page ?? 1;
    useEffect(() => {
        const normalized = pageText.replace(/[٠-٩۰-۹]/g, digit => '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹'.indexOf(digit) % 10);
        const page = Number(normalized);
        if (!/^\d+$/.test(normalized) || page < 1 || page > lastPage || filters.page === page) return;
        const timer = setTimeout(() => setFilters(current => ({ ...current, page })), 300);
        return () => clearTimeout(timer);
    }, [pageText, filters.page, lastPage]);

    function filter(change) {
        setPageText('1');
        setFilters(current => ({ ...current, ...change, page: 1 }));
    }

    function submit(event) {
        event.preventDefault();
        event.currentTarget.querySelector('input[type="search"]')?.blur();
        setCorrected('');
        filter({ search: input.trim() });
    }

    function move(page) {
        if (window.matchMedia('(max-width: 767px)').matches) {
            results.current?.scrollIntoView({ block: 'start' });
        }
        setPageText(String(page));
        setFilters(current => ({ ...current, page }));
    }

    return <section className="pharmacy-profile-catalog" aria-labelledby="pharmacy-medicines">
        <div className="pharmacy-inventory-heading">
            <h2 id="pharmacy-medicines">{t('أدوية الصيدلية', 'Medicines at this pharmacy')}</h2>
            {reviewUrl && <a href={reviewUrl}>{t('راجع المسودة', 'Review draft')}</a>}
        </div>
        {mobileMap}
        {selected && <PharmacyInventoryCard featured medicine={selected} {...{ language, profile, draft, searchUrl }} />}
        <form className="pharmacy-inventory-search" role="search" onSubmit={submit}>
            <div className="smart-medicine-query"><CustomerIcon name="search" /><input type="search" enterKeyHint="search" value={input} maxLength={150}
                placeholder={t('ابحث عن دواء', 'Search medicines')} aria-label={t('ابحث عن دواء', 'Search medicines')}
                onChange={event => { setCorrected(''); setInput(event.target.value); }} />
                <SmartMedicineButton language={language} value={input} onResult={term => {
                    setCorrected(term); setInput(term); filter({ search: term });
                }} />
            </div>
            <button type="submit" className="pharmacy-profile-primary">{t('بحث', 'Search')}</button>
        </form>
        <div className="pharmacy-inventory-filters">
            <label><input type="checkbox" checked={Boolean(filters.in_stock)}
                onChange={event => filter({ in_stock: Number(event.target.checked) })} />{t('المتوفر فقط', 'In stock only')}</label>
            <label><input type="checkbox" checked={filters.dispensing === 'prescription'}
                onChange={event => filter({ dispensing: event.target.checked ? 'prescription' : '' })} />{t('بوصفة طبية', 'Prescription only')}</label>
            <label>{t('الترتيب', 'Sort')} <select value={filters.sort} onChange={event => filter({ sort: event.target.value })}>
                <option value="asc">{t('الاسم تصاعديًا', 'Name A–Z')}</option>
                <option value="desc">{t('الاسم تنازليًا', 'Name Z–A')}</option>
                <option value="priceAsc">{t('الأقل سعرًا', 'Lowest price')}</option>
                <option value="priceDesc">{t('الأعلى سعرًا', 'Highest price')}</option>
            </select></label>
            <button type="button" className="pharmacy-profile-secondary" onClick={() => {
                setInput(''); setCorrected(''); setPageText('1'); setFilters(defaults);
            }}>{t('مسح الفلاتر', 'Clear filters')}</button>
        </div>
        {corrected && <p role="status">{t('نعرض نتائج البحث عن', 'Showing results for')} <bdi>{corrected}</bdi></p>}
        <ReservationDraftFeedback feedback={draft.feedback} onDismiss={draft.dismiss} />
        <div ref={results} data-inventory-results="" aria-busy={busy}>
            {error ? <p><Toast error>{t('تعذّر تحميل الأدوية.', 'Could not load medicines.')}</Toast> {' '}
                <button type="button" className="pharmacy-profile-secondary" onClick={() => setFilters(current => ({ ...current }))}>
                    {t('إعادة المحاولة', 'Retry')}
                </button></p> : <>
                {busy && !result && <div className="pharmacy-inventory-grid">
                    <Skeleton variant="booking" count={6} label={t('جارٍ تحميل الأدوية…', 'Loading medicines…')} />
                </div>}
                {result && <p className="pharmacy-inventory-count" role="status">
                    {number.format(result.meta.total) + ' ' + t('عبوة دواء', 'medicine packs')}
                </p>}
                {result && (result.data.length ? <div className="pharmacy-inventory-grid">
                    {result.data.map(medicine => <PharmacyInventoryCard key={medicine.id} {...{ medicine, language, profile, draft, searchUrl }} />)}
                </div> : <p className="pharmacy-profile-panel">{t('لا توجد أدوية مطابقة.', 'No matching medicines.')}</p>)}
            </>}
        </div>
        {!error && Boolean(result?.meta.total) && <nav className="pharmacy-inventory-pager" aria-label={t('صفحات الأدوية', 'Medicine pages')}>
            <label>{t('النتائج في الصفحة', 'Results per page')}<select value={filters.per_page} onChange={event => filter({ per_page: Number(event.target.value) })}>
                {pageSizes.map(size => <option key={size} value={size}>{number.format(size)}</option>)}
            </select></label>
            <div><button type="button" className="pharmacy-profile-secondary" disabled={busy || filters.page <= 1}
                onClick={() => move(filters.page - 1)}>{t('السابق', 'Previous')}</button>
                <input type="text" inputMode="numeric" maxLength={6} value={pageText} onChange={event => setPageText(event.target.value)}
                    aria-label={t('رقم الصفحة', 'Page number')} />
                <bdi>/ {number.format(lastPage)}</bdi>
                <button type="button" className="pharmacy-profile-secondary" disabled={busy || filters.page >= lastPage}
                    onClick={() => move(filters.page + 1)}>{t('التالي', 'Next')}</button></div>
        </nav>}
    </section>;
}
