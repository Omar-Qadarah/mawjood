import ManagementSearchInput from '../../components/fields/ManagementSearchInput';
import ManagementFilters from '../../components/fields/ManagementFilters';
import Toast from '../../components/Toast.jsx';
import Skeleton from '../../components/Skeleton.jsx';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import AdminIcon from '../../components/layout/AdminIcon.jsx';
import OwnerTable from '../../components/table/OwnerTable.jsx';
import { useAdminResource } from '../../api/useAdminResource.js';
import AdminInsurerDetails from './AdminInsurerDetails.jsx';
import { insurerDisplayName } from './insurerNames.js';
import '../admin-review/reviewRequests.css';
import './adminInsurance.css';

const InsurerEditor = lazy(() => import('./AdminInsurerEditor.jsx'));
const endpoint = '/admin/insurance-companies';
const narrowScreen = () => window.matchMedia('(max-width: 1024px)').matches;
const positiveInt = (raw, fallback) => {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : fallback;
};

export default function AdminInsurance({ language, header, filters, updateFilters }) {
    const t = (ar, en) => language === 'ar' ? ar : en;
    const statusLabel = row => row.is_active ? t('نشطة', 'Active') : t('غير نشطة', 'Inactive');
    const status = ['active', 'inactive'].includes(filters.status) ? filters.status : '';
    const sort = ['name', 'status'].includes(filters.sort) ? filters.sort : '';
    const direction = sort ? filters.direction === 'desc' ? 'desc' : 'asc' : '';
    const page = positiveInt(filters.page, 1);
    const size = [10, 20, 50, 100].includes(Number(filters.per_page)) ? Number(filters.per_page) : 10;
    const id = positiveInt(filters.id, 0);
    const savedSearch = (filters.search ?? '').slice(0, 120);
    const [search, setSearch] = useState(savedSearch);
    const [expandedId, setExpandedId] = useState(0);
    const [listRevision, setListRevision] = useState(0);
    const [detailRevision, setDetailRevision] = useState(0);
    const [previousPages, setPreviousPages] = useState(1);
    const [editor, setEditor] = useState(null);
    const [savedNotice, setSavedNotice] = useState(null);
    const trigger = useRef(null);
    const rows = useRef(null);
    const rowButtons = useRef(new Map());
    const searchTimer = useRef(null);
    const mobileScroll = useRef(0);
    const snapshot = useRef(null);
    snapshot.current = { search: savedSearch, status, sort, direction, id: id || '',
        page: page > 1 ? page : '', per_page: size === 10 ? '' : size };

    const query = useMemo(() => ({ search: savedSearch || undefined, status: status || undefined,
        sort: sort === 'name' ? 'name_' + language : sort || undefined, direction: direction || undefined,
        page, per_page: size }), [savedSearch, status, sort, direction, language, page, size]);
    const list = useAdminResource(endpoint, query, listRevision);
    const detail = useAdminResource(id ? endpoint + '/' + id : null, undefined, detailRevision);
    const items = list.data?.data ?? [];
    const pages = list.data?.last_page;
    const expanded = Boolean(id && expandedId === id);

    useEffect(() => {
        setSearch(savedSearch);
        return () => clearTimeout(searchTimer.current);
    }, [savedSearch]);

    useEffect(() => {
        if (!pages) return;
        setPreviousPages(pages);
        if (page > pages) updateFilters({ ...snapshot.current, page: pages > 1 ? pages : '' }, true);
    }, [pages, page, updateFilters]);

    function change(patch) {
        clearTimeout(searchTimer.current);
        setExpandedId(0);
        if (rows.current) rows.current.scrollTop = 0;
        updateFilters({ ...snapshot.current, search: search.trim(), page: '', id: '', ...patch }, true);
    }

    function typeSearch(value) {
        setSearch(value);
        clearTimeout(searchTimer.current);
        if (value.trim() !== savedSearch) searchTimer.current = setTimeout(() => change({ search: value.trim() }), 220);
    }

    function openRow(rowId) {
        clearTimeout(searchTimer.current);
        setSearch(savedSearch);
        setExpandedId(0);
        if (narrowScreen()) mobileScroll.current = window.scrollY;
        updateFilters({ ...snapshot.current, id: rowId });
        if (narrowScreen()) window.scrollTo(0, 0);
    }

    function closeDetail() {
        setExpandedId(0);
        updateFilters({ ...snapshot.current, id: '' }, true);
        requestAnimationFrame(() => {
            if (narrowScreen()) window.scrollTo(0, mobileScroll.current);
            rowButtons.current.get(id)?.focus({ preventScroll: true });
        });
    }

    function openEditor(event, item) {
        clearTimeout(searchTimer.current);
        trigger.current = event.currentTarget;
        setSearch(savedSearch);
        setEditor({ item });
        setSavedNotice(null);
    }

    function closeEditor() {
        setEditor(null);
        requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
    }

    function saved(item, editing) {
        setEditor(null);
        setSavedNotice(editing ? 'updated' : 'created');
        setListRevision(value => value + 1);
        setDetailRevision(value => value + 1);
        if (editing) {
            requestAnimationFrame(() => document.getElementById('admin-insurer-title')?.focus({ preventScroll: true }));
        } else {
            setExpandedId(0);
            if (narrowScreen()) mobileScroll.current = window.scrollY;
            updateFilters({ ...snapshot.current, id: item.id, page: '',
                status: status && status !== (item.is_active ? 'active' : 'inactive') ? '' : status,
                search: '',
            });
            if (narrowScreen()) window.scrollTo(0, 0);
        }
    }

    const columns = [['name', t('شركة التأمين', 'Insurance company')], ['status', t('الحالة', 'Status')]];
    return <>
        <main className="admin-panel admin-review-list admin-insurance-list" aria-labelledby="admin-page-title"
            data-detail={id ? expanded ? 'full' : 'split' : 'none'} inert={expanded}>
            <header className="admin-header">
                {header}
                <div className="admin-review-filters admin-insurance-filters">
                    <label className="admin-review-search"><AdminIcon name="search" />
                        <ManagementSearchInput language={language} value={search} maxLength={120} aria-label={t('ابحث باسم شركة التأمين', 'Search by insurance company')}
                            placeholder={t('ابحث باسم شركة التأمين', 'Search by insurance company')} onChange={event => typeSearch(event.target.value)} />
                    </label>
                    <button type="button" className="admin-outline admin-insurer-save admin-insurance-add"
                        aria-label={t('إضافة شركة تأمين', 'Add insurance company')} title={t('إضافة شركة تأمين', 'Add insurance company')}
                        aria-haspopup="dialog" onClick={event => openEditor(event, null)}><AdminIcon name="plus" /></button>
                    <ManagementFilters language={language}
                        count={[status].filter(Boolean).length} onClear={() => change({ status: '' })}>
                        <select value={status} aria-label={t('حالة الشركة', 'Company status')} onChange={event => change({ status: event.target.value })}>
                            <option value="">{t('كل الحالات', 'All statuses')}</option>
                            <option value="active">{t('نشطة', 'Active')}</option>
                            <option value="inactive">{t('غير نشطة', 'Inactive')}</option>
                        </select>
                    </ManagementFilters>
                </div>
            </header>
            <OwnerTable language={language} columns={columns} state={{ page, size, sort, order: direction === 'desc' ? -1 : direction ? 1 : 0, query: savedSearch }}
                items={items} pagination={{ pages: pages ?? Math.max(page, previousPages) }} rowsRef={rows}
                busy={list.loading} resultsLabel={t('نتائج شركات التأمين', 'Insurance company results')}
                onChange={values => change({
                    page: values.page > 1 ? values.page : '',
                    ...(values.size ? { per_page: values.size === 10 ? '' : values.size } : {}),
                    ...(values.sort ? { sort: values.order ? values.sort : '', direction: values.order > 0 ? 'asc' : values.order < 0 ? 'desc' : '' } : {}),
                })}
                renderRow={row => <button type="button" className="admin-review-row admin-insurance-row" key={row.id} aria-pressed={id === row.id}
                    onClick={() => openRow(row.id)} ref={element => {
                        if (element) rowButtons.current.set(row.id, element);
                        else rowButtons.current.delete(row.id);
                    }}>
                    <span><strong><bdi>{insurerDisplayName(row, language)}</bdi></strong></span>
                    <span className="admin-review-badge" data-status={row.is_active ? 'active' : 'inactive'}>{statusLabel(row)}</span>
                </button>}
                empty={<div className="admin-review-empty">{list.loading
                    ? <Skeleton variant="table" label={t('جارٍ تحميل شركات التأمين…', 'Loading insurance companies…')} />
                    : list.error
                        ? <><Toast error>{t('تعذّر تحميل شركات التأمين.', 'Could not load insurance companies.')}</Toast>
                            <button className="admin-outline" type="button" onClick={() => setListRevision(value => value + 1)}>{t('إعادة المحاولة', 'Try again')}</button></>
                        : <><p role="status">{t('لا توجد شركات تأمين مطابقة.', 'No insurance companies match.')}</p>
                            {(savedSearch || status) && <button className="admin-outline" type="button" onClick={() => {
                                setSearch('');
                                change({ search: '', status: '' });
                            }}>{t('مسح البحث وعوامل التصفية', 'Clear search and filters')}</button>}</>}</div>} />
        </main>
        {id > 0 && <AdminInsurerDetails key={id} id={id} row={items.find(row => row.id === id)} result={detail}
            language={language} expanded={expanded} statusLabel={statusLabel} onClose={closeDetail}
            onExpand={() => setExpandedId(expanded ? 0 : id)} onRetry={() => setDetailRevision(value => value + 1)} onEdit={openEditor} />}
        {savedNotice && <Toast>{savedNotice === 'created'
            ? t('تمت إضافة شركة التأمين.', 'Insurance company added.')
            : t('تم حفظ بيانات الشركة.', 'Company details saved.')}</Toast>}
        {editor && <Suspense fallback={<span role="status" className="admin-insurance-announcement">{t('جارٍ فتح النافذة…', 'Opening dialog…')}</span>}>
            <InsurerEditor insurer={editor.item} language={language} onClose={closeEditor} onSaved={saved} />
        </Suspense>}
    </>;
}

