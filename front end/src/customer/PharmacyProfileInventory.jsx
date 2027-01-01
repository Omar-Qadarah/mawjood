import { defaults, preference, pageSizes } from '../services/inventoryStartup.js';
import Pagination from './Pagination.jsx';
import DirectoryFilters from './DirectoryFilters.jsx';
import useMobileLayout from './useMobileLayout';
import Toast from '../components/Toast.jsx';
import Skeleton from '../components/Skeleton.jsx';
import { useLiveStock } from '../hooks/useLiveRead.js';
import MedicineSearchInput from './MedicineSearchInput';
import { useEffect, useRef, useState } from 'react';
import { listPharmacyMedicines } from '../services/pharmacyDirectory';
import PharmacyInventoryCard from './PharmacyInventoryCard.jsx';
import ReservationDraftFeedback, { useReservationDraft } from './ReservationDraftFeedback';

export default function PharmacyProfileInventory({ profile, language, medicineUrl, searchUrl, mobileMap, selectedId, takeInventory }) {
    const ar = language === 'ar';
    const t = (arabic, english) => ar ? arabic : english;
    const number = new Intl.NumberFormat(ar ? 'ar-JO' : 'en-JO');
    const mobile = useMobileLayout();
    const draft = useReservationDraft();
    const reviewUrl = draft.reviewUrlFor(profile.id);
    const [input, setInput] = useState(() => selectedId ? '' :
        (new URLSearchParams(window.location.search).get('pack_search') || '').trim().slice(0, 150));
    const [filters, setFilters] = useState(() => ({ ...defaults, search: input, per_page: preference.read() }));
    const [corrected, setCorrected] = useState('');
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState(false);
    const catalog = useRef(null);
    const [selected, setSelected] = useState(profile.selectedMedicine ?? null);

    const positioned = useRef(false);
    const cardsReady = Boolean(selected || result || error);
    useEffect(() => {
        if (positioned.current || !cardsReady) return;
        if (!selectedId && window.location.hash !== '#pharmacy-medicines') return;
        const frame = requestAnimationFrame(() => {
            const card = catalog.current?.querySelector('.pharmacy-inventory-card');
            const target = card || catalog.current;
            if (!target) return;
            positioned.current = true;
            target.scrollIntoView({ block: 'start', behavior: 'instant' });
            const button = card?.querySelector('.pharmacy-profile-primary');
            if (button) {
                const bottom = button.getBoundingClientRect().bottom;
                const limit = window.innerHeight - (mobile ? 106 : 24);
                if (bottom > limit) window.scrollBy({ top: bottom - limit, behavior: 'instant' });
            }
        });
        return () => cancelAnimationFrame(frame);
    }, [selectedId, cardsReady, mobile]);

    useEffect(() => {
        const query = input.trim();
        if (query === filters.search) return;
        const timer = setTimeout(() => {
            setCorrected('');
            setFilters(current => ({ ...current, search: query, page: 1 }));
        }, 350);
        return () => clearTimeout(timer);
    }, [input, filters.search]);

    useEffect(() => {
        const controller = new AbortController();
        setBusy(true);
        setError(false);
        const read = takeInventory?.(filters, controller.signal)
            ?? listPharmacyMedicines(medicineUrl, { ...filters, catalog: 1, lang: language }, controller.signal);
        read
            .then(result => {
                if (controller.signal.aborted) return;
                setResult(result);
            })
            .catch(() => { if (!controller.signal.aborted) setError(true); })
            .finally(() => { if (!controller.signal.aborted) setBusy(false); });
        return () => controller.abort();
    }, [medicineUrl, language, filters, takeInventory]);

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

    function filter(change) {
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
        setFilters(current => ({ ...current, page }));
    }

    const activeCount = filters.in_stock + Number(Boolean(filters.dispensing)) + Number(filters.sort !== defaults.sort);
    const fields = <>
            <label className={mobile ? "directory-check" : undefined}><input type="checkbox" checked={Boolean(filters.in_stock)}
                onChange={event => filter({ in_stock: Number(event.target.checked) })} />{t('المتوفر فقط', 'In stock only')}</label>
            <label className={mobile ? "directory-check" : undefined}><input type="checkbox" checked={filters.dispensing === 'prescription'}
                onChange={event => filter({ dispensing: event.target.checked ? 'prescription' : '' })} />{t('بوصفة طبية', 'Prescription only')}</label>
            <label>{t('الترتيب', 'Sort')} <select value={filters.sort} onChange={event => filter({ sort: event.target.value })}>
                <option value="asc">{t('الاسم تصاعديًا', 'Name A–Z')}</option>
                <option value="desc">{t('الاسم تنازليًا', 'Name Z–A')}</option>
            </select></label>
            <button type="button" className="pharmacy-profile-secondary" onClick={() => {
                setInput(''); setCorrected(''); setFilters(current => ({ ...defaults, per_page: current.per_page }));
            }}>{t('مسح الفلاتر', 'Clear filters')}</button>
        </>;

    return <section ref={catalog} className="pharmacy-profile-catalog" aria-labelledby="pharmacy-medicines">
        <div className="pharmacy-inventory-heading">
            <h2 id="pharmacy-medicines">{t('أدوية الصيدلية', 'Medicines at this pharmacy')}</h2>
            {mobileMap}
            {reviewUrl && <a href={reviewUrl}>{t('راجع المسودة', 'Review draft')}</a>}
        </div>
        {selected && <PharmacyInventoryCard featured medicine={selected} {...{ language, profile, draft, searchUrl }} />}
        <form className="pharmacy-inventory-search" role="search" onSubmit={submit}>
            <MedicineSearchInput language={language} enterKeyHint="search" value={input} maxLength={150}
                placeholder={t('ابحث عن دواء', 'Search medicines')} aria-label={t('ابحث عن دواء', 'Search medicines')}
                onChange={event => { setCorrected(''); setInput(event.target.value); }}
                onScan={term => { setCorrected(''); setInput(term); filter({ search: term }); }}
                onResult={term => {
                    setCorrected(term); setInput(term); filter({ search: term });
                }} />
            <button type="submit" className="pharmacy-profile-primary">{t('بحث', 'Search')}</button>
            {mobile && <DirectoryFilters t={t} count={activeCount}>{fields}</DirectoryFilters>}
        </form>
        {!mobile && <div className="pharmacy-inventory-filters">{fields}</div>}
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
        {!error && Boolean(result?.meta.total) && <Pagination
            key={filters.page} className="pharmacy-inventory-pager" buttonClass="pharmacy-profile-secondary" {...{ busy, number, t }}
            current={filters.page} last={lastPage} size={filters.per_page} sizes={pageSizes}
            onPage={move} onSize={size => filter({ per_page: preference.save(size) })} />}
    </section>;
}
