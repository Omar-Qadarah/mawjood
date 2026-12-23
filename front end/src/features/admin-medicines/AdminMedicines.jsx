import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import SmartMedicineButton from '../../customer/SmartMedicineButton.jsx';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminMedicineDetails from './AdminMedicineDetails.jsx';
import { catalogVisibilities, formGroups, localized, medicineName, medicineStrength, packageLabel, visibility } from './medicineDisplay.js';
import '../admin-review/reviewRequests.css';
import './adminMedicines.css';

const MedicineEditor = lazy(() => import('./AdminMedicineEditor.jsx'));
const sorts = ['name', 'strength', 'package', 'status'];
const endpoint = '/admin/medicines';
const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;

function positiveInt(raw, fallback) {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export default function AdminMedicines({ pending, language, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const savedSearch = (filters.search ?? '').slice(0, 150);
    const catalog = Object.hasOwn(catalogVisibilities, filters.catalog_visibility) ? filters.catalog_visibility : '';
    const form = Object.hasOwn(formGroups, filters.form_group) ? filters.form_group : '';
    const page = positiveInt(filters.page, 1);
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const sort = sorts.includes(filters.sort) ? filters.sort : '';
    const direction = sort ? filters.direction === 'desc' ? 'desc' : 'asc' : '';
    const id = positiveInt(filters.id, 0);
    const [search, setSearch] = useState(savedSearch);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [previousPageCount, setPreviousPageCount] = useState(1);
    const [editor, setEditor] = useState(null);
    const editorTrigger = useRef(null);
    const [announcement, setAnnouncement] = useState(null);
    const rowsRef = useRef(null);
    const rowButtons = useRef(new Map());
    const mobileScroll = useRef(0);
    const searchTimer = useRef(null);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, catalog_visibility: catalog, form_group: form, sort, direction,
        id: id || '', page: page === 1 ? '' : page, per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({
        view: 'table', search: savedSearch || undefined, catalog_visibility: catalog || undefined, form_group: form || undefined,
        sort: sort === 'name' && language === 'ar' ? 'name_ar' : sort || undefined,
        direction: direction || undefined, page, per_page: size,
    }), [savedSearch, catalog, form, sort, direction, language, page, size]);
    const list = useAdminResource(endpoint, query, listRevision, pending);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
    const pageCount = list.data?.meta?.last_page;
    const expanded = Boolean(id && expandedId === id);

    useEffect(() => {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
        return () => clearTimeout(searchTimer.current);
    }, [savedSearch]);

    useEffect(() => {
        if (!pageCount) return;
        setPreviousPageCount(pageCount);
        if (page > pageCount) updateFilters({ ...snapshot.current, page: pageCount === 1 ? '' : pageCount }, true);
    }, [pageCount, page, updateFilters]);

    function change(patch) {
        clearTimeout(searchTimer.current);
        setExpandedId(0);
        updateFilters({ ...snapshot.current, search: search.trim(), page: '', id: '', ...patch }, true);
    }

    function typeSearch(value) {
        clearTimeout(searchTimer.current);
        setSearch(value);
        if (value.trim() !== savedSearch) {
            searchTimer.current = setTimeout(() => change({ search: value.trim() }), 220);
        }
    }

    const openRow = useCallback(rowId => {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }, [savedSearch, updateFilters]);

    function closeDetail() {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
        requestAnimationFrame(() => {
            if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
            rowButtons.current.get(id)?.focus({ preventScroll: true });
        });
    }

    function openEditor(event, item) {
        editorTrigger.current = event.currentTarget;
        setAnnouncement(null);
        setEditor({ item });
    }

    function closeEditor() {
        setEditor(null);
        requestAnimationFrame(() => editorTrigger.current?.focus({ preventScroll: true }));
    }

    function saved(item, editing, photo) {
        setEditor(null);
        setAnnouncement(!editing ? t('تمت إضافة الدواء.', 'Medicine added.')
            : photo.removed ? t('تم حفظ التغييرات وحذف صورة العبوة.', 'Changes saved and package photo removed.')
            : photo.file ? t('تم حفظ التغييرات وصورة العبوة.', 'Changes and package photo saved.')
            : t('تم حفظ تغييرات الدواء.', 'Medicine changes saved.'));
        setListRevision(value => value + 1);
        setDetailRevision(value => value + 1);
        if (editing) {
            requestAnimationFrame(() => document.getElementById('admin-medicine-detail-title')?.focus({ preventScroll: true }));
        } else {
            openRow(item.id);
        }
    }

    const renderRow = useCallback(row => {
        const status = visibility(row);
        const names = row.ingredients?.map(ingredient => medicineName(ingredient, language)).join(' + ');
        return <button type="button" className="admin-review-row admin-medicine-row" key={row.id} aria-pressed={id === row.id}
            onClick={() => openRow(row.id)} ref={element => {
                if (element) rowButtons.current.set(row.id, element);
                else rowButtons.current.delete(row.id);
            }}>
            <span><strong><bdi>{medicineName(row, language)}</bdi></strong>{names && <small><bdi>{names}</bdi></small>}</span>
            <span><bdi>{medicineStrength(row, language)}</bdi></span>
            <span><bdi>{packageLabel(row, language)}</bdi></span>
            <span><span className="admin-review-badge" data-status={status}>{localized(catalogVisibilities[status], language)}</span></span>
        </button>;
    }, [id, language, openRow]);

    const columns = [
        ['name', t('الدواء', 'Medicine')], ['strength', t('التركيز', 'Strength')],
        ['package', t('العبوة', 'Package')], ['status', t('حالة الإدراج', 'Status')],
    ];

    return <>
        <main className="admin-panel admin-review-list admin-medicine-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-medicine-filters">
                    <div className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput language={language} maxLength={150} value={search} aria-label={t('ابحث عن دواء', 'Search medicines')}
                            placeholder={t('ابحث باسم الدواء أو المادة الفعالة', 'Search by medicine or active ingredient')}
                            onChange={event => typeSearch(event.target.value)} />
                        <SmartMedicineButton language={language} value={search} onResult={typeSearch} />
                    </div>
                    <button type="button" className="admin-outline admin-primary admin-medicine-add"
                        aria-haspopup="dialog" aria-label={t('إضافة دواء', 'Add medicine')} title={t('إضافة دواء', 'Add medicine')}
                        onClick={event => openEditor(event, null)}><AdminIcon name="plus" /></button>
                    <ManagementFilters language={language} className="admin-medicine-selects"
                        count={[catalog, form].filter(Boolean).length} onClear={() => change({ catalog_visibility: '', form_group: '' })}>
                        <select aria-label={t('حالة الإدراج', 'Catalog status')} value={catalog} onChange={event => change({ catalog_visibility: event.target.value })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            {Object.entries(catalogVisibilities).map(([key, labels]) => <option value={key} key={key}>{localized(labels, language)}</option>)}
                        </select>
                        <select aria-label={t('الشكل الدوائي', 'Dosage form')} value={form} onChange={event => change({ form_group: event.target.value })}>
                            <option value="">{t('كل الأشكال الدوائية', 'All forms')}</option>
                            {Object.entries(formGroups).map(([key, labels]) => <option value={key} key={key}>{localized(labels, language)}</option>)}
                        </select>
                    </ManagementFilters>
                </div>
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order: direction === 'desc' ? -1 : direction ? 1 : 0, query: savedSearch }}
                items={items} pagination={{ pages: pageCount ?? Math.max(page, previousPageCount) }} rowsRef={rowsRef}
                busy={list.loading} resultsLabel={t('نتائج الأدوية', 'Medicine results')}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size === 10 ? '' : values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={renderRow}
                empty={<div className="admin-review-empty">{list.loading
                    ? <Skeleton variant="table" label={t('جارٍ تحميل الأدوية…', 'Loading medicines…')} />
                    : list.error
                        ? <><Toast error>{t('تعذّر تحميل الأدوية.', 'Could not load medicines.')}</Toast><button type="button" className="admin-outline"
                            onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد أدوية مطابقة.', 'No medicines match.')}</p>{(savedSearch || catalog || form) &&
                            <button type="button" className="admin-outline" onClick={() => { setSearch(''); change({ search: '', catalog_visibility: '', form_group: '' }); }}>
                                {t('مسح البحث وعوامل التصفية', 'Clear search and filters')}
                            </button>}</>}</div>} />
        </main>
        {id > 0 && <AdminMedicineDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail} language={language}
            expanded={expanded} onClose={closeDetail} onExpand={() => setExpandedId(expanded ? 0 : id)}
            onRetry={() => setDetailRevision(value => value + 1)} onEdit={openEditor} />}
        <Toast onDismiss={() => setAnnouncement(null)}>{announcement}</Toast>
        {editor && <Suspense fallback={<span className="admin-medicine-announcement" role="status">{t('جارٍ فتح النافذة…', 'Opening editor…')}</span>}>
            <MedicineEditor language={language} item={editor.item} onClose={closeEditor} onSaved={saved} />
        </Suspense>}
    </>;
}

