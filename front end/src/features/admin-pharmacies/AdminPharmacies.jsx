import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import ReservationDateFilter from '../../components/fields/ReservationDateFilter.jsx';
import { citiesByRegion, cityLabel, nameFor, regionLabel } from '../pharmacies/pharmacyData.js';
import AdminPharmacyDetails from './AdminPharmacyDetails.jsx';
import { pharmacyDisplayStatus, useAdminPharmacies } from './adminPharmaciesApi.js';
import '../admin-review/reviewRequests.css';
import './adminPharmacies.css';

const Editor = lazy(() => import('./AdminPharmacyEditor.jsx'));

const statuses = ['active', 'pending', 'suspended'];
const sorts = ['name', 'governorate', 'city', 'status'];
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Amman' }).format(new Date());

function validDate(raw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw ?? '')) return '';
    const date = new Date(raw + 'T12:00:00Z');
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === raw ? raw : '';
}

function positiveInt(value, fallback = 0) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : fallback;
}

export default function AdminPharmacies({ language, theme, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const labels = { active: t('نشطة', 'Active'), pending: t('بانتظار الموافقة', 'Awaiting approval'), suspended: t('موقوفة', 'Suspended'), rejected: t('مرفوضة', 'Rejected') };
    const status = statuses.includes(filters.status) ? filters.status : '';
    const governorate = Object.hasOwn(citiesByRegion, filters.governorate ?? '') ? filters.governorate : '';
    const cities = citiesByRegion[governorate]?.cities ?? [];
    const city = cities.includes(filters.city) ? filters.city : '';
    const from = validDate(filters.from);
    const to = validDate(filters.to);
    const id = positiveInt(filters.id);
    const page = positiveInt(filters.page, 1);
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const sort = sorts.includes(filters.sort) ? filters.sort : '';
    const order = sort && filters.direction === 'desc' ? -1 : sort ? 1 : 0;
    const savedSearch = (filters.search ?? '').slice(0, 100);
    const [search, setSearch] = useState(savedSearch);
    const [editor, setEditor] = useState(null);
    const editTrigger = useRef(null);
    const [expanded, setExpanded] = useState(false);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [pagination, setPagination] = useState(null);
    const listRef = useRef(null);
    const detailsHeading = useRef(null);
    const lastOpened = useRef(null);
    const mobileScroll = useRef(0);
    const rowButtons = useRef(new Map());
    const timer = useRef(null);
    const filterSnapshot = useRef(null);
    filterSnapshot.current = { governorate, status, city, from, to, search: savedSearch, sort,
        direction: order ? order === -1 ? 'desc' : 'asc' : '', page: page > 1 ? page : '', per_page: size === 10 ? '' : size, id: id || '' };

    useEffect(() => {
        setSearch(savedSearch);
    }, [savedSearch]);

    useEffect(() => () => clearTimeout(timer.current), []);

    const query = useMemo(() => ({
        search: savedSearch || undefined, governorate: governorate || undefined, status: status || undefined,
        city: city || undefined, from: from || undefined, to: to || undefined,
        sort: sort && language === 'ar' && sort === 'name' ? 'name_ar' : sort || undefined,
        direction: order ? order > 0 ? 'asc' : 'desc' : undefined, page, per_page: size,
    }), [savedSearch, governorate, status, city, from, to, sort, order, language, page, size]);
    const detail = useAdminPharmacies(id ? '/' + id : null, undefined, detailRevision);
    const list = useAdminPharmacies('', query, listRevision);
    const items = list.data?.data ?? [];
    const meta = list.data?.meta;
    const pageMeta = meta ?? pagination;

    useEffect(() => {
        if (meta) setPagination(meta);
        if (meta && page > meta.last_page) updateFilters({ ...filterSnapshot.current, page: meta.last_page }, true);
    }, [meta, page, updateFilters]);

    function update(patch, replace = true) {
        clearTimeout(timer.current);
        const next = { ...filterSnapshot.current, ...patch };
        if (search.trim() !== savedSearch && patch.search === undefined) next.search = search.trim();
        updateFilters(next, replace);
    }

    function change(patch) {
        setExpanded(false);
        update({ page: '', id: '', ...patch });
    }

    function openEditor(event, site = null) {
        editTrigger.current = event.currentTarget;
        setEditor({ site });
    }

    function closeEditor() {
        setEditor(null);
        requestAnimationFrame(() => editTrigger.current?.focus({ preventScroll: true }));
    }

    function refreshPharmacies() {
        setListRevision(value => value + 1);
        setDetailRevision(value => value + 1);
    }

    function saved(savedId, editing) {
        refreshPharmacies();
        setEditor(null);
        if (editing) requestAnimationFrame(() => detailsHeading.current?.focus({ preventScroll: true }));
        else update({ id: savedId }, false);
    }

    function openRow(row) {
        lastOpened.current = row.id;
        if (window.matchMedia('(max-width: 1024px)').matches) mobileScroll.current = window.scrollY;
        setExpanded(false);
        update({ id: row.id }, false);
        if (window.matchMedia('(max-width: 1024px)').matches) window.scrollTo(0, 0);
    }

    function closeDetail() {
        setExpanded(false);
        update({ id: '' });
        requestAnimationFrame(() => {
            if (window.matchMedia('(max-width: 1024px)').matches) window.scrollTo(0, mobileScroll.current);
            rowButtons.current.get(id || lastOpened.current)?.focus({ preventScroll: true });
        });
    }

    const columns = [['name', t('الصيدلية', 'Pharmacy')], ['governorate', t('المحافظة', 'Governorate')],
        ['city', t('المدينة', 'City')], ['status', t('الحالة', 'Status')]];
    const label = t('نتائج الصيدليات', 'Pharmacy results');
    const date = value => new Intl.DateTimeFormat(t('ar-JO', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
    const dateRange = [from, to].filter(Boolean).map(date).join(' – ');
    const errorLabel = list.error?.status === 403 || list.error?.status === 401
        ? t('تعذّر الوصول إلى الصيدليات. تحقّق من صلاحية الجلسة.', 'Could not access pharmacies. Check your session.')
        : t('تعذّر تحميل الصيدليات.', 'Could not load pharmacies.');

    return <>
        <main className="admin-panel admin-review-list admin-pharmacy-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={Boolean(id && expanded)}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-pharmacy-filter-bar">
                    <label className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput language={language} maxLength={100} value={search} aria-label={t('ابحث عن صيدلية', 'Search pharmacies')}
                            placeholder={t('ابحث عن صيدلية أو رقم ترخيص', 'Search by pharmacy or licence')}
                            onChange={event => {
                                const value = event.target.value;
                                setSearch(value);
                                clearTimeout(timer.current);
                                timer.current = setTimeout(() => {
                                    setExpanded(false);
                                    updateFilters({ ...filterSnapshot.current, search: value.trim(), page: '', id: '' }, true);
                                }, 220);
                            }} />
                    </label>
                    <button type="button" className="admin-outline admin-primary admin-pharmacy-add"
                        aria-label={t('إضافة صيدلية', 'Add pharmacy')} title={t('إضافة صيدلية', 'Add pharmacy')} onClick={event => openEditor(event)}>
                        <AdminIcon name="plus" />
                    </button>
                    <ReservationDateFilter language={language} from={from} to={to} anchorDate={today()} onChange={change} />
                    <ManagementFilters language={language} className="admin-pharmacy-selects"
                        count={[status, governorate, city].filter(Boolean).length} onClear={() => change({ status: '', governorate: '', city: '' })}>
                        <select aria-label={t('الحالة', 'Status')} value={status} onChange={event => change({ status: event.target.value })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            {statuses.map(key => <option key={key} value={key}>{labels[key]}</option>)}
                        </select>
                        <select aria-label={t('المحافظة', 'Governorate')} value={governorate}
                            onChange={event => change({ governorate: event.target.value, city: '' })}>
                            <option value="">{t('كل المحافظات', 'All governorates')}</option>
                            {Object.keys(citiesByRegion).map(key => <option key={key} value={key}>{regionLabel(key, language)}</option>)}
                        </select>
                        <select aria-label={t('المدينة', 'City')} value={city} disabled={!governorate}
                            onChange={event => change({ city: event.target.value })}>
                            <option value="">{t('كل المدن', 'All cities')}</option>
                            {cities.map(key => <option key={key} value={key}>{cityLabel(key, language)}</option>)}
                        </select>
                    </ManagementFilters>
                </div>
                {dateRange && <div className="admin-pharmacy-period">
                    <span>{t('تاريخ الإضافة', 'Date added')} · <bdi>{dateRange}</bdi></span>
                    <button type="button" className="admin-outline admin-icon-button" onClick={() => change({ from: '', to: '' })}
                        aria-label={t('مسح الفترة', 'Clear date range')}><AdminIcon name="close" /></button>
                </div>}
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order, query: savedSearch }} items={items}
                pagination={pageMeta ? { pages: pageMeta.last_page } : { pages: page }} rowsRef={listRef}
                busy={list.loading} resultsLabel={label}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={row => <button type="button" className="admin-review-row admin-pharmacy-row" key={row.id}
                    aria-pressed={id === row.id} onClick={() => openRow(row)}
                    ref={element => { if (element) rowButtons.current.set(row.id, element); else rowButtons.current.delete(row.id); }}>
                    <span><strong><bdi>{nameFor(row, language)}</bdi></strong></span>
                    <span>{regionLabel(row.governorate, language)}</span>
                    <span>{cityLabel(row.city, language)}</span>
                    <span><span className="admin-review-badge" data-status={pharmacyDisplayStatus(row)}>{labels[pharmacyDisplayStatus(row)]}</span></span>
                </button>}
                empty={<div className="admin-review-empty">
                    {list.loading ? <Skeleton variant="table" label={t('جارٍ تحميل الصيدليات…', 'Loading pharmacies…')} /> : list.error
                        ? <><Toast error>{errorLabel}</Toast><button type="button" className="admin-outline" onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد صيدليات مطابقة.', 'No pharmacies match.')}</p>
                            {(savedSearch || governorate || status || city || from || to) && <button type="button" className="admin-outline"
                                onClick={() => { setSearch(''); change({ search: '', governorate: '', status: '', city: '', from: '', to: '' }); }}>
                                {t('مسح البحث وعوامل التصفية', 'Clear search and filters')}
                            </button>}</>}
                </div>} />
        </main>
        {id > 0 && <AdminPharmacyDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} headingRef={detailsHeading} expanded={expanded} onClose={closeDetail}
            onExpand={() => setExpanded(previous => !previous)} onRetry={() => setDetailRevision(value => value + 1)} onEdit={openEditor} onDecisionChanged={refreshPharmacies} />}
        {editor && <Suspense fallback={<p role="status" className="admin-pharmacy-editor-loading">{t('جارٍ فتح النافذة…','Opening editor…')}</p>}>
            <Editor language={language} theme={theme} site={editor.site} onSaved={saved} onClose={closeEditor} />
        </Suspense>}
    </>;
}
